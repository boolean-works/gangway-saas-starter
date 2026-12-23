import Box from "@mui/material/Box"
import Chip from "@mui/material/Chip"
import Table from "@mui/material/Table"
import TableBody from "@mui/material/TableBody"
import TableCell from "@mui/material/TableCell"
import TableContainer from "@mui/material/TableContainer"
import TableHead from "@mui/material/TableHead"
import TableRow from "@mui/material/TableRow"
import Typography from "@mui/material/Typography"
import Check from "@mui/icons-material/Check"
import type { Metadata } from "next"
import { ActionForm, Field } from "@/components/forms"
import { Initials, PageHeader, Section, day, srOnly } from "@/components/ui"
import { changeRole, inviteMember, leaveOrg, removeMember, revokeInvite } from "@/lib/actions/org"
import { seatLimit } from "@/lib/billing"
import { can, canActOn, ROLE_LABEL, ROLES, type Action } from "@/lib/permissions"
import { requireOrg } from "@/lib/session"

export const metadata: Metadata = { title: "Team" }

const MATRIX: { action: Action; label: string }[] = [
  { action: "project.create", label: "Add projects" },
  { action: "project.delete", label: "Delete projects" },
  { action: "member.invite", label: "Invite people" },
  { action: "member.remove", label: "Remove members" },
  { action: "member.role", label: "Change roles" },
  { action: "billing.view", label: "See billing" },
  { action: "billing.manage", label: "Change plan and seats" },
  { action: "activity.view", label: "Read the activity log" },
  { action: "org.delete", label: "Delete the organisation" },
]

export default async function TeamPage() {
  const s = await requireOrg()
  const [members, invites] = await Promise.all([s.store.members(s.org.id), s.store.invites(s.org.id)])
  const limit = seatLimit(s.org)
  const me = { id: s.user.id, role: s.role }

  return (
    <>
      <PageHeader title="Team" intro={`${members.length + invites.length} of ${limit} seats in use. Each member and each pending invite takes a seat.`} />
      <Box sx={{ display: "grid", gap: 2 }}>
        {can(s.role, "member.invite") ? (
          <Section title="Invite someone" id="invite" intro="They'll get an email with a link that works for 7 days, and only for that address.">
            <ActionForm action={inviteMember} row resetOnSuccess submit="Send invite">
              <Field name="email" label="Email" type="email" required sx={{ flex: "2 1 240px" }} />
              <Field name="role" label="Role" select defaultValue="member" sx={{ flex: "1 1 150px" }} slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}>
                <option value="member">Member</option>
                {s.role === "owner" ? <option value="admin">Admin</option> : null}
              </Field>
            </ActionForm>
          </Section>
        ) : null}

        <Section title={`Members (${members.length})`} id="members">
          <Box component="ul" sx={{ listStyle: "none", p: 0, m: 0, display: "grid" }}>
            {members.map((m) => {
              const target = { id: m.user.id, role: m.role }
              const mayRole = canActOn(me, target, "member.role")
              const mayRemove = canActOn(me, target, "member.remove")
              return (
                <Box component="li" key={m.user.id} sx={{ display: "flex", flexWrap: "wrap", gap: 1.5, alignItems: "center", py: 1.5, borderBottom: 1, borderColor: "divider" }}>
                  <Box sx={{ display: "flex", gap: 1.5, alignItems: "center", flex: "1 1 240px", minWidth: 0 }}>
                    <Initials name={m.user.name} />
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 800 }}>{m.user.name}{m.user.id === s.user.id ? " (you)" : ""}</Typography>
                      <Typography variant="body2" sx={{ color: "text.secondary", overflowWrap: "anywhere" }}>{m.user.email} · joined {day(m.joinedAt)}</Typography>
                    </Box>
                  </Box>
                  <Box sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap" }}>
                    {mayRole ? (
                      <ActionForm action={changeRole} row submit="Save" submitProps={{ variant: "outlined", "aria-label": `Save role for ${m.user.name}` }}>
                        <input type="hidden" name="userId" value={m.user.id} />
                        <Field name="role" select defaultValue={m.role} label={`Role for ${m.user.name}`} sx={{ width: 190 }} slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}>
                          <option value="member">Member</option>
                          <option value="admin">Admin</option>
                          <option value="owner">Owner (hand over)</option>
                        </Field>
                      </ActionForm>
                    ) : (
                      <Chip label={ROLE_LABEL[m.role]} color={m.role === "owner" ? "primary" : "default"} variant={m.role === "owner" ? "filled" : "outlined"} />
                    )}
                    {mayRemove ? (
                      <ActionForm action={removeMember} submit="Remove" submitProps={{ variant: "text", color: "error", "aria-label": `Remove ${m.user.name}` }}>
                        <input type="hidden" name="userId" value={m.user.id} />
                      </ActionForm>
                    ) : m.user.id === s.user.id && s.role !== "owner" ? (
                      <ActionForm action={leaveOrg} submit="Leave" submitProps={{ variant: "text", color: "error" }} />
                    ) : null}
                  </Box>
                </Box>
              )
            })}
          </Box>
        </Section>

        <Section title={`Pending invites (${invites.length})`} id="invites">
          {invites.length === 0 ? (
            <Typography sx={{ color: "text.secondary" }}>No invites waiting.</Typography>
          ) : (
            <Box component="ul" sx={{ listStyle: "none", p: 0, m: 0, display: "grid", gap: 1 }}>
              {invites.map((i) => (
                <Box component="li" key={i.id} sx={{ display: "flex", gap: 2, alignItems: "center", flexWrap: "wrap", border: 1, borderColor: "divider", borderRadius: 2, px: 2, py: 1 }}>
                  <Box sx={{ flex: "1 1 220px", minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 800, overflowWrap: "anywhere" }}>{i.email}</Typography>
                    <Typography variant="body2" sx={{ color: "text.secondary" }}>{ROLE_LABEL[i.role]} · expires {day(i.expiresAt)}</Typography>
                  </Box>
                  {can(s.role, "member.invite") ? (
                    <ActionForm action={revokeInvite} submit="Withdraw" submitProps={{ variant: "text", color: "error", "aria-label": `Withdraw the invite for ${i.email}` }}>
                      <input type="hidden" name="id" value={i.id} />
                    </ActionForm>
                  ) : null}
                </Box>
              ))}
            </Box>
          )}
        </Section>

        <Section title="What each role can do" id="roles" intro="The same table the server checks before every action.">
          <TableContainer>
            <Table size="small" aria-labelledby="roles">
              <TableHead>
                <TableRow><TableCell>Action</TableCell>{ROLES.map((r) => <TableCell key={r} align="center">{ROLE_LABEL[r]}</TableCell>)}</TableRow>
              </TableHead>
              <TableBody>
                {MATRIX.map((row) => (
                  <TableRow key={row.action}>
                    <TableCell>{row.label}</TableCell>
                    {ROLES.map((r) => (
                      <TableCell key={r} align="center">
                        {can(r, row.action) ? <Check fontSize="small" color="success" titleAccess="Allowed" /> : <><Box component="span" aria-hidden="true" sx={{ color: "text.secondary" }}>—</Box><Box component="span" sx={srOnly}>Not allowed</Box></>}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Section>
      </Box>
    </>
  )
}
