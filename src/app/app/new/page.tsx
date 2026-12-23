import { ActionForm, Field } from "@/components/forms"
import { PageHeader, Section } from "@/components/ui"
import { createOrg } from "@/lib/actions/org"

export default function NewOrgPage() {
  return (
    <>
      <PageHeader title="Create an organisation" intro="You're not in an organisation at the moment. Create one, or ask someone to invite you to theirs." />
      <Section title="Organisation" id="new-org">
        <ActionForm action={createOrg} submit="Create organisation">
          <Field name="name" label="Organisation name" required />
        </ActionForm>
      </Section>
    </>
  )
}
