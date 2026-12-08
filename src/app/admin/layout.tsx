import type { Metadata } from "next";
import Link from "next/link";
import { currentAdminUsername } from "@/lib/admin-auth";
import { siteUrl, staffUrl } from "@/lib/public-url";
import StaffNav from "@/components/admin/StaffNav";
import "@tabler/core/dist/css/tabler.min.css";
import "./admin.css";
import "./staff.css";

export const metadata: Metadata = {
  title: "GADDA Staff",
  robots: { index: false, follow: false },
  ...(process.env.ADMIN_SITE_URL ? { metadataBase: new URL(staffUrl()) } : {}),
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const username = await currentAdminUsername();
  return <div className="staff-app">
    <header className="staff-top">
      <Link href="/admin" className="staff-logo">GADDA <span className="fs-5 fw-normal">Staff</span></Link>
      <div className="staff-meta">
        <a href={siteUrl()} target="_blank" rel="noopener noreferrer">Open storefront ↗</a>
        {username && <>
          <span>{username}</span>
          <form action="/api/admin/logout" method="post"><button className="btn btn-sm btn-outline-light" type="submit">Sign out</button></form>
        </>}
      </div>
    </header>
    {username ? <div className="staff-grid">
      <StaffNav />
      <div className="staff-body" id="main">{children}</div>
    </div> : <div className="staff-login" id="main">{children}</div>}
  </div>;
}
