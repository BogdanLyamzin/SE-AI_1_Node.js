import { AppShell } from "@/components/app-shell";
import { ContactDetails } from "@/components/contact-details";
export default async function ContactPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <AppShell>
      <ContactDetails id={id} />
    </AppShell>
  );
}
