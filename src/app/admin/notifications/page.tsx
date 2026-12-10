import { requireAdmin } from "@/lib/admin-overview";
import NotificationStatusPanel from "@/components/admin/NotificationStatusPanel";
import { phoneOtpConfigured } from "@/lib/gadda-otp-phone";
import { googleSignInAvailable } from "@/lib/workos-customer";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  await requireAdmin();
  return <main className="staff-main staff-notifications">
    <header className="staff-heading"><div><h1>Notifications &amp; verification</h1>
      <p>Send a test email, check delivery status, and enable push on your device.</p></div></header>
    <NotificationStatusPanel />
    <div className="row g-3 mt-2">
      <div className="col-sm-6"><section className="card card-body"><h2 className="h3">Google sign-in</h2>
        <p className="mb-0">{googleSignInAvailable() ? "WorkOS configuration is present." : "Add WorkOS credentials and enable Google sign-in in AuthKit."}</p>
      </section></div>
      <div className="col-sm-6"><section className="card card-body"><h2 className="h3">Phone verification</h2>
        <p className="mb-0">{phoneOtpConfigured() ? "A phone-code provider is configured. Sends may use provider credit." : "Set up WhatsApp or Fast2SMS to enable phone codes. Google and email sign-in can operate independently."}</p>
      </section></div>
    </div>
  </main>;
}
