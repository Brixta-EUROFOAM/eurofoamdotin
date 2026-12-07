import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ProductListing from "@/components/store/ProductListing";
import TrustStrip from "@/components/store/TrustStrip";
import HelpStrip from "@/components/store/HelpStrip";
import JsonLd from "@/components/store/JsonLd";
import { getStoreData } from "@/lib/store";
import { breadcrumbLd } from "@/lib/seo";
import { siteUrl } from "@/lib/public-url";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shop GADDA Regular, Pro & Ultimate",
  description: "Compare GADDA mattresses by firmness, foam layers, exact size and thickness. Prices include GST and delivery to eligible Assam and Meghalaya PIN codes.",
  alternates: { canonical: "/mattresses" },
};

export default async function MattressesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const { products, site } = await getStoreData();
  const nonce = (await headers()).get("x-nonce") || undefined;

  return (
    <>
      <Header />
      <JsonLd
        nonce={nonce}
        data={[
          breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Mattresses", path: "/mattresses" },
          ]),
          {
            "@context": "https://schema.org",
            "@type": "ItemList",
            itemListElement: products.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: siteUrl(`/mattresses/${p.slug}`), name: p.name })),
          },
        ]}
      />
      <main id="main">
        <header className="g-page-head">
          <div className="g-wrap">
            <nav aria-label="Breadcrumb">
              <ol className="g-crumbs">
                <li>
                  <Link href="/">Home</Link>
                </li>
                <li aria-current="page">Mattresses</li>
              </ol>
            </nav>
            <h1 className="g-h1" style={{ fontSize: "clamp(2.4rem, 5.6vw, 4.6rem)" }}>
              {q ? <>Mattresses matching &ldquo;{q}&rdquo;</> : "All mattresses"}
            </h1>
            <p className="g-lede">
              Choose the feel you prefer, then select your exact dimensions on the product page. Delivery is included for eligible PIN codes in Assam and Meghalaya. If you need help deciding, {" "}
              <Link href="/sleep-quiz" className="g-link">
                take the quiz
              </Link>{" "}
              or{" "}
              <Link href="/compare" className="g-link">
                compare them
              </Link>
              .
            </p>
            <p><Link href="/size-guide#queen-size">Check queen dimensions</Link> · <Link href="/mattresses/guwahati#equal-size-prices">Compare same-size prices in Guwahati</Link></p>
          </div>
        </header>
        <section className="g-section g-section--tight">
          <div className="g-wrap">
            <h2 className="g-h2" style={{ fontSize: "clamp(1.4rem, 3vw, 1.8rem)", marginBottom: 20 }}>
              Choose your mattress
            </h2>
            <ProductListing products={products} query={q} pick={site.homeStoryProductSlug} />
          </div>
        </section>
        <TrustStrip />
        <HelpStrip />
      </main>
      <Footer />
    </>
  );
}
