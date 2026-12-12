import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ProductBuyBox from "@/components/ProductBuyBox";
import ProductCard from "@/components/ProductCard";
import ProductGallery from "@/components/store/ProductGallery";
import JsonLd from "@/components/store/JsonLd";
import LawTag, { CareStrip } from "@/components/store/LawTag";
import HindiNote from "@/components/store/HindiNote";
import Faq from "@/components/store/Faq";
import Reviews from "@/components/store/Reviews";
import { money } from "@/lib/catalog";
import { configuredMattressPrice, mattressPrice } from "@/lib/mattress-pricing";
import { getProduct, getStoreData } from "@/lib/store";
import { BUSINESS, warrantyLabel } from "@/lib/business";
import { getSizing, groupsOf, SIZE_GROUPS, toCm, type SizeRow } from "@/lib/sizes";
import { swatchFor } from "@/lib/content";
import { breadcrumbLd } from "@/lib/seo";
import { enhancedProductLd } from "@/lib/local-seo";
import LocalAnswers from "@/components/store/LocalAnswers";
import { realEmail, phoneLink } from "@/lib/contact";
import { razorpayReady } from "@/lib/razorpay";

export const dynamic = "force-dynamic";

type Props = PageProps<"/mattresses/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const p = await getProduct(slug);
  if (!p) return { title: "Mattress not found" };
  return {
    title: `${p.name} Mattress in Guwahati`,
    description: `Shop ${p.name} in Guwahati from ${money(p.basePrice)}. Compare real foam layers, firmness, available sizes and ${BUSINESS.trialNights}-night trial terms.`,
    alternates: { canonical: `/mattresses/${p.slug}` },
    openGraph: { type: "website", title: `${p.name} Mattress | GADDA`, description: p.shortDescription, url: `/mattresses/${p.slug}`, images: [{ url: p.image, alt: `${p.name} mattress` }] },
    twitter: { card: "summary_large_image", images: [p.image] },
  };
}

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ProductPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const mattress = await getProduct(slug);
  if (!mattress) notFound();

  const { products, reviews, site } = await getStoreData();
  const nonce = (await headers()).get("x-nonce") || undefined;
  const others = products.filter((p) => p.slug !== mattress.slug);
  const mine = reviews.filter((r) => r.product?.toLowerCase().includes(mattress.name.toLowerCase()));
  const warranty = warrantyLabel(mattress.slug);
  const sizing = getSizing(site);
  const rows = mattress.sizes as SizeRow[];
  const sizeGroups = groupsOf(rows);
  const query = await searchParams;
  const requestedSize = rows.find((row) => row.label === firstParam(query.size));
  const requestedHeight = mattress.heights.find((row) => row.label === firstParam(query.height));
  const queen = SIZE_GROUPS.find((group) => group.id === "Queen")!.common;
  const defaultSize = rows.find((row) => row.length === queen[0] && row.width === queen[1]) ?? rows[Math.min(2, rows.length - 1)];
  const size = requestedSize?.label ?? defaultSize?.label ?? "";
  const height = requestedHeight?.label ?? mattress.heights[0]?.label ?? "";
  const initiallyOpenPicker = firstParam(query.variant) === "true";
  const selectedOffer = (requestedSize || requestedHeight) && size && height ? {
    size,
    height,
    price: configuredMattressPrice(mattress, size, height, (mattress.options ?? []).map((option) => option.choices[0]), sizing.customFee),
  } : undefined;
  const phone = phoneLink(site.phone);
  const email = realEmail(site.email);
  const maxPrice = Math.max(...mattress.sizes.flatMap((s) =>
    mattress.heights.flatMap((h) =>
      ["", ...(mattress.options || []).flatMap((o) => o.choices.map((c) => c.label))].map((v) =>
        mattressPrice(mattress, s.label, h.label, v) ?? (mattress.basePrice + s.priceAdd + h.priceAdd)
      )
    )
  ));

  return (
    <>
      <Header />
      <JsonLd
        nonce={nonce}
        data={[
          enhancedProductLd(mattress, selectedOffer),
          breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Mattresses", path: "/mattresses" },
            { name: mattress.name, path: `/mattresses/${mattress.slug}` },
          ]),
        ]}
      />
      <main id="main">
        <div className="g-wrap">
          <nav aria-label="Breadcrumb" style={{ paddingTop: 20 }}>
            <ol className="g-crumbs">
              <li>
                <Link prefetch={false} href="/">Home</Link>
              </li>
              <li>
                <Link prefetch={false} href="/mattresses">Mattresses</Link>
              </li>
              <li aria-current="page">{mattress.name}</li>
            </ol>
          </nav>
          <div className="g-pdp">
            <ProductGallery mattress={mattress} trialNights={BUSINESS.trialNights} customSizes={sizing.customEnabled} />
            <ProductBuyBox
              key={JSON.stringify([mattress.slug, requestedSize?.label, requestedHeight?.label, initiallyOpenPicker])}
              mattress={mattress}
              trialNights={BUSINESS.trialNights}
              warranty={warranty}
              sizing={sizing}
              initialSize={size}
              initialHeight={height}
              initialConfirmed={Boolean(requestedSize)}
              initiallyOpenPicker={initiallyOpenPicker}
              onlinePay={razorpayReady()}
            />
          </div>
        </div>

        <LocalAnswers product={mattress} nonce={nonce} />
        <section className="g-section g-section--cream" aria-labelledby="inside-title">
          <div className="g-wrap g-split" style={{ alignItems: "start" }}>
            <div>
              <h2 className="g-h2" id="inside-title">
                What&apos;s inside, top to bottom
              </h2>
              <p className="g-lede">{mattress.longDescription}</p>
              <ul className="g-vs-list" style={{ marginTop: 24 }}>
                {mattress.features.map((f) => (
                  <li key={f}>
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="g-layers">
              {mattress.layers.map((layer) => (
                <div className="g-layer" key={layer.name}>
                  <span className="g-layer-swatch" style={{ background: swatchFor(layer.visualKind, layer.name) }} aria-hidden="true" />
                  <div>
                    <b>{layer.name}</b>
                    <p>{layer.description}</p>
                    {[layer.material, layer.thickness, layer.density && `Density ${layer.density}`].filter(Boolean).length ? (
                      <small>{[layer.material, layer.thickness, layer.density && `Density ${layer.density}`].filter(Boolean).join(", ")}</small>
                    ) : null}
                  </div>
                </div>
              ))}
              {(mattress.options || []).map((o) => (
                <p key={o.id} className="g-note" style={{ textAlign: "left", margin: 0 }}>
                  {o.label}: choose {o.choices.map((c) => c.label).join(" or ")} above.
                </p>
              ))}
            </div>
          </div>
        </section>

        <section className="g-section" id="size-chart" aria-labelledby="chart-title">
          <div className="g-wrap">
            <div className="g-head">
              <div>
                <h2 className="g-h2" id="chart-title">
                  Every size, every price
                </h2>
                <p className="g-lede">
                  Prices include GST and delivery. Measure the inside of your bed frame and find the row that matches.
                </p>
              </div>
              <Link prefetch={false} href="/size-guide" className="g-btn g-btn--ghost">
                How to measure
              </Link>
            </div>
            <div className="g-chart">
              {sizeGroups.map((g) => (
                <div className="g-chart-group" key={g.id}>
                  <h3>{g.id}</h3>
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Length × breadth</th>
                        {mattress.heights.map((h) => (
                          <th scope="col" key={h.label} className="num">
                            {h.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {g.rows.map((r) => (
                        <tr key={r.label}>
                          <th scope="row">
                            {r.length ? `${r.length} × ${r.width} in` : r.label}
                            {r.length ? <small>{toCm(r.length)} × {toCm(r.width!)} cm</small> : null}
                          </th>
                          {mattress.heights.map((h) => (
                            <td key={h.label} className="num">
                              {money(mattressPrice(mattress, r.label, h.label) ?? (mattress.basePrice + r.priceAdd + h.priceAdd))}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
            {sizing.customEnabled ? (
              <p className="g-note" style={{ textAlign: "left", marginTop: 18 }}>
                Bed not on the list? Choose <b>Custom</b> in the size picker and type your measurements — priced by
                exact square footage{sizing.customFee ? ` + ${money(sizing.customFee)} custom cutting` : ""}.
              </p>
            ) : null}
          </div>
        </section>

        <section className="g-section" aria-labelledby="specs-title">
          <div className="g-wrap g-split" style={{ alignItems: "start" }}>
            <div>
              <h2 className="g-h2" id="specs-title">
                The details
              </h2>
              <p className="g-lede">
                Everything the label on the mattress says, here before you buy. Questions?{" "}
                <Link prefetch={false} href="/contact" className="g-link">
                  Ask us
                </Link>
                .
              </p>
              <HindiNote>लेबल पढ़ो</HindiNote>
              <p className="g-care-title">Look after it and it looks after you</p>
              <CareStrip />
            </div>
            <LawTag
              name={mattress.name}
              code={`GD-${mattress.slug.replace("gadda-", "").slice(0, 3).toUpperCase()}`}
              rows={[
                ["Feel", mattress.firmness],
                [
                  "Sizes",
                  `${sizeGroups.map((g) => g.id).join(", ")}${sizing.customEnabled ? ", or any custom size" : ""} (all dimensions in the size chart above)`,
                ],
                ["Heights", mattress.heights.map((h) => h.label).join(", ")],
                ["Price (MRP, incl. all taxes)", `${money(mattress.basePrice)} to ${money(maxPrice)}, by size, height and options`],
                ["Net quantity", "1 mattress"],
                ["Country of origin", BUSINESS.countryOfOrigin],
                [
                  "Manufactured and marketed by",
                  `${BUSINESS.legalName}${BUSINESS.manufacturerAddress.length ? `, ${BUSINESS.manufacturerAddress.join(", ")}` : ""}`,
                ],
                [
                  "Trial",
                  <>
                    {BUSINESS.trialNights} nights. <Link prefetch={false} href="/policies/trial">Terms</Link>
                  </>,
                ],
                [
                  "Warranty",
                  <>
                    {warranty}. <Link prefetch={false} href="/policies/warranty">What&apos;s covered</Link>
                  </>,
                ],
                ["Consumer care", [phone?.label, email, BUSINESS.supportHours].filter(Boolean).join(", ")],
              ]}
            />
          </div>
        </section>

        <div id="reviews">
          <Reviews reviews={mine} />
        </div>

        <Faq limit={5} nonce={nonce} title={`Questions about the ${mattress.name}`} id="pdp-faq" />

        {others.length ? (
          <section className="g-section g-section--cream" aria-labelledby="others-title">
            <div className="g-wrap">
              <div className="g-head">
                <h2 className="g-h2" id="others-title">
                  The other two
                </h2>
                <Link prefetch={false} href="/compare" className="g-btn g-btn--ghost">
                  Compare all three
                </Link>
              </div>
              <div className="g-products g-products--two g-rail">
                {others.map((p) => (
                  <ProductCard key={p.slug} mattress={p} />
                ))}
              </div>
            </div>
          </section>
        ) : null}
      </main>
      <Footer />
    </>
  );
}
