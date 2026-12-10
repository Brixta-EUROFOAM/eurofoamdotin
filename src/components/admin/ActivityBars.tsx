const steps = [
  ["page_view", "Store visits"],
  ["product_view", "Product views"],
  ["add_to_cart", "Added to cart"],
  ["checkout_start", "Started checkout"],
  ["order_created", "Order submitted"],
  ["callback_submit", "Requested a callback"],
  ["shipment_lookup", "Looked up a shipment"],
  ["campaign_click", "Clicked a banner"],
];

export default function ActivityBars({ counts }: { counts: Record<string, number> }) {
  const max = Math.max(1, ...Object.values(counts));
  if (!Object.values(counts).some(Boolean)) return <p className="text-secondary mb-0">Activity appears here after shoppers allow analytics and interact with the store.</p>;
  return <div>
    {steps.map(([key, label]) => <div className="staff-activity-row" key={key}>
      <span>{label}</span><meter aria-label={label} min={0} max={max} value={counts[key] || 0} /><b>{(counts[key] || 0).toLocaleString("en-IN")}</b>
    </div>)}
  </div>;
}
