import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import JsonLd from "@/components/store/JsonLd";
import { breadcrumbLd, faqLd } from "@/lib/seo";
import { getStoreData } from "@/lib/store";
import { money } from "@/lib/catalog";
import { standardMattressOffer } from "@/lib/mattress-pricing";
import { dimLabel, getSizing } from "@/lib/sizes";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Mattress Prices – Compare GADDA Sizes",
  description: "Compare mattress prices for the same queen size and thickness. Check delivery by PIN code and send GADDA any listing for a second opinion.",
  alternates: { canonical: "/mattresses/prices" },
  openGraph: { images: [{ url: "https://gadda.store/edge-preview/gadda-pro/og-gadda-pro.jpg", alt: "GADDA Pro mattress construction" }},], title: "Mattress Price Comparison | GADDA", description: "GADDA mattress sizes, specifications, pricing and PIN-based delivery checks.", url: "/mattresses/prices" },
  twitter: { images: ["https://gadda.store/edge-preview/gadda-pro/og-gadda-pro.jpg"], card: "summary_large_image" },
};

const questions = [
  { q: "Where can I buy a GADDA mattress online?", a: "You can compare and order GADDA Regular, Pro and Ultimate mattresses through the GADDA website. Check your delivery PIN code on the mattress product page before buying. The website publishes material layers, available sizes, price and policies for comparison; a local walk-in showroom is not currently advertised." },
  { q: "Which GADDA mattresses use high-density foam?", a: "GADDA Pro lists a 32D high-resilience foam support core, while Ultimate lists a 40D high-resilience core. Firmness and feel differ across the line. 'Orthopedic' is not a substitute for an individual clinical recommendation; compare the product construction and your support preferences before ordering." },
  { q: "How long does GADDA mattress delivery take?", a: "Delivery time is not a guaranteed blanket 24-hour or 48-hour promise. Use the delivery PIN checker on the product page to see the current estimated window for your location. GADDA confirms delivery details before dispatch, and estimates can change with transporter availability." },
  { q: "Can I order a custom-size mattress?", a: "The website offers selectable standard dimensions and a custom measurement option when available. To order a custom size, measure the inside dimensions of the frame and choose the thickness you need. The checkout price is calculated from your chosen mattress, area and available upgrades." },
  { q: "How can I compare 6-inch and 8-inch mattress prices?", a: "Open a GADDA product page and select the exact bed dimensions and thickness to see the calculated amount. Regular and Pro have 6-inch and 8-inch options, while Ultimate has 8-inch and 10-inch options. Confirm your Assam or Meghalaya PIN code for delivery eligibility before checkout." },
  { q: "Where does GADDA deliver?", a: "GADDA sells to eligible delivery PIN codes in Assam and Meghalaya. Not every address in either state is automatically serviceable; enter your six-digit PIN code to check availability and an estimated delivery window." },
];

export default async function MattressPricesPage() {
  const { site, products } = await getStoreData();
  const nonce = (await headers()).get("x-nonce") || undefined;
  const lengths = [72, 75];
  const { customFee } = getSizing(site);
  const sameSize = products.map((product) => ({
    product,
    offers: lengths.map((length) => standardMattressOffer(product, dimLabel("Queen", length, 60), "8 inch", customFee)),
  }));
  const hasComparison = sameSize.some(({ offers }) => offers.some(Boolean));
  return <>
    <Header />
    <JsonLd nonce={nonce} data={[
      breadcrumbLd([{ name: "Home", path: "/" }, { name: "Mattresses", path: "/mattresses" }, { name: "Mattress prices", path: "/mattresses/prices" }]),
      faqLd(questions),
    ]} />
    <main id="main">
      <header className="g-page-head"><div className="g-wrap">
        <nav aria-label="Breadcrumb"><ol className="g-crumbs"><li><Link href="/">Home</Link></li><li><Link href="/mattresses">Mattresses</Link></li><li aria-current="page">Mattress prices</li></ol></nav>
        <h1 className="g-h1">Mattress Prices – Compare Sizes and Thickness</h1>
        <p className="g-lede">Compare mattresses by exact size, thickness and price before you order. Enter your delivery PIN code on the product page to see whether we can deliver and get an estimated window.</p>
        <div className="g-hero-cta">
          <Link className="g-btn g-btn--orange" href={hasComparison ? "#equal-size-prices" : "/mattresses"}>Compare mattress prices</Link>
          <Link className="g-btn g-btn--ghost" href="/mattress-check">Send us a mattress listing</Link>
        </div>
      </div></header>
      <section className="g-section"><div className="g-wrap">
        <h2 className="g-h2">Which GADDA mattress should I compare?</h2>
        <p className="g-lede">Regular is the base foam option; Pro uses memory foam and a 32D HR support core with an optional pocket-spring configuration; Ultimate uses cooling memory foam, adaptive foam and a 40D HR support core with an optional latex upgrade. Verify the exact chosen construction and price on the product page.</p>
        <div className="g-chart"><table><caption>Actual catalogue details and currently displayed prices</caption>
          <thead><tr><th scope="col">Model</th><th scope="col">Core / support</th><th scope="col">Listed heights</th><th scope="col">Starting price (INR)</th></tr></thead>
          <tbody>{products.map((p) => <tr key={p.slug}>
            <th scope="row"><Link href={`/mattresses/${p.slug}`}>{p.name}</Link></th>
            <td>{p.layers.filter((l) => l.density).map((l) => `${l.name} ${l.density}`).join(", ") || p.layers.at(-1)?.name || "See product"}</td>
            <td>{p.heights.map((h) => h.label).join(", ")}</td><td>{money(p.basePrice)}</td>
          </tr>)}</tbody></table></div>
        <p>Starting prices include GST and delivery to eligible PIN codes. The total depends on the size, thickness and any upgrades you select.</p>
      </div></section>
      {hasComparison ? (
        <section className="g-section" aria-labelledby="equal-size-prices"><div className="g-wrap">
          <h2 className="g-h2" id="equal-size-prices">Compare 8-inch queen mattress prices</h2>
          <p className="g-lede">Pick the column that matches your bed frame. Each price opens that exact size on the product page so you can check delivery to your PIN code.</p>
          <div className="g-chart"><table>
            <caption>8-inch queen mattresses in the default configuration, with GST and eligible delivery</caption>
            <thead><tr><th scope="col">Model</th><th scope="col">Firmness</th>{lengths.map((length) => <th scope="col" key={length}>{length} × 60 in</th>)}</tr></thead>
            <tbody>{sameSize.map(({ product, offers }) => (
              <tr key={product.slug}>
                <th scope="row">{product.name}</th><td>{product.firmness}</td>
                {offers.map((offer, index) => <td key={lengths[index]}>{offer
                  ? <Link href={offer.href} aria-label={`${product.name}, ${lengths[index]} × 60 × 8 inches, ${money(offer.price)}. Check delivery.`}>{money(offer.price)}</Link>
                  : "Unavailable"}</td>)}
              </tr>
            ))}</tbody>
          </table></div>
          <p>Still measuring? <Link href="/size-guide#queen-size">Check which queen size fits</Link>. The 100-night trial is subject to the <Link href="/policies/trial">published terms</Link>.</p>
          <p><Link className="g-btn g-btn--orange" href="/sleep-quiz#sleepmatch">Find the right feel</Link> <Link className="g-link" href="/compare">Explore all configurations</Link></p>
        </div></section>
      ) : null}
      <section className="g-section g-section--cream"><div className="g-wrap g-prose">
        <h2 className="g-h2">Comparing a mattress shop quote with an online listing?</h2>
        <p>Ask both sellers to quote the same length, width and thickness, including GST and delivery to your PIN code. Ask for each foam layer’s material, thickness and density. Check whether someone will pick up a return at your address and what that costs, especially for a custom size.</p>
        <p>Have a listing or a screenshot of a quote? <Link href="/mattress-check">Send it to GADDA for a second opinion</Link>. We’ll tell you what’s documented and what you still need to ask the seller.</p>
        <p><Link href="/guides/wakefit-classic-mattress-listing-check">See how we checked an 8-inch Wakefit Classic listing</Link>.</p>
      </div></section>
      <section className="g-section"><div className="g-wrap g-prose" style={{maxWidth:920}}>
        <h2 className="g-h2">Mattress pricing questions</h2>
        {questions.map((f) => <article key={f.q}><h3>{f.q}</h3><p>{f.a}</p></article>)}
        <p><Link href="/size-guide">Mattress size guide</Link> · <Link href="/policies/shipping">Delivery policy</Link> · <Link href="/contact">Contact GADDA</Link></p>
      </div></section>
    </main>
    <Footer />
  </>;
}
