"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const groups = [
  { routes: [
    ["/admin", "Overview"],
    ["/admin/orders", "Orders & delivery"],
    ["/admin/crm", "Callback inbox"],
    ["/admin/customers", "Customers"],
  ] },
  { routes: [
    ["/admin/analytics", "Shopping activity"],
    ["/admin/roas", "Campaign performance"],
    ["/admin/storefront", "Storefront & banners"],
  ] },
  { routes: [
    ["/admin/notifications", "Notifications"],
    ["/admin/ops", "Operations settings"],
    ["/ops", "Fulfilment board"],
  ] },
];

export default function StaffNav() {
  const path = usePathname();
  return <nav aria-label="Staff navigation" className="staff-links">
    {groups.map(({ routes }) => <div key={routes[0][0]} className="staff-nav-group">
      {routes.map(([href, label]) => <Link href={href} key={href} aria-current={path === href ? "page" : undefined}>{label}</Link>)}
    </div>)}
  </nav>;
}
