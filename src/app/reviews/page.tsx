import type { Metadata } from "next";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Reviews from "@/components/store/Reviews";
import HelpStrip from "@/components/store/HelpStrip";
import { getStoreData } from "@/lib/store";
import { money } from "@/lib/catalog";
import { BUSINESS } from "@/lib/business";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "GADDA Mattress Reviews & User Experiences",
  description: "Explore GADDA mattress reviews, early-user experiences, personalised mattress construction and published product specifications.",
  alternates: { canonical: "/reviews" },
};

export default async function ReviewsPage() {
  const { reviews, products } = await getStoreData();

  const models = products.filter(p =>
    ["gadda-regular", "gadda-pro", "gadda-ultimate"].includes(p.slug)
  );
  return (
    <>
      <Header />
      <main id="main">
        <header className="g-page-head">
          <div className="g-wrap">
            <nav aria-label="Breadcrumb">
              <ol className="g-crumbs">
                <li>
                  <Link href="/">Home</Link>
                </li>
                <li aria-current="page">Reviews</li>
              </ol>
            </nav>
            <h1 className="g-h1" style={{ fontSize: "clamp(2.4rem, 5.6vw, 4.6rem)" }}>
              Slept on it. Then said so.
            </h1>
            <p className="g-lede">
              Explore customer reviews, early-user experiences
              and the construction behind our mattresses.
              Friends-and-family feedback is identified separately
              from purchase reviews.
            </p>
          </div>
        </header>
        <section className="g-section g-section--cream">
          <div className="g-wrap">
            <h2 className="g-h2">Real experiences with GADDA</h2>
            <p className="g-lede">
              Early feedback from friends and family,
              paraphrased from their reported experiences.
            </p>

            <div style={{
              display: "grid",
              gridTemplateColumns:
                "repeat(auto-fit, minmax(min(100%, 320px), 1fr))",
              gap: 24,
              marginTop: 32
            }}>

              <article style={{
                padding: 28,
                border: "1px solid #d9d5cc",
                borderRadius: 16,
                background: "#fff"
              }}>
                <small>ACTIVE LIFESTYLE</small>
                <h3>Comfort after a workout</h3>
                <p>
                  An early GADDA user who regularly exercises
                  at the gym reported finding the mattress
                  helpful for resting after training.
                </p>
                <ul>
                  <li>Regular gym-going lifestyle</li>
                  <li>Positive feedback on post-workout rest</li>
                </ul>
                <hr />
                <b>Early product user</b>
                <p>
                  <small>
                    Friends-and-family feedback.
                    Identity withheld.
                  </small>
                </p>
                <Link className="g-link" href="/mattresses">
                  Explore GADDA mattresses
                </Link>
              </article>

              <article style={{
                padding: 28,
                border: "1px solid #d9d5cc",
                borderRadius: 16,
                background: "#fff"
              }}>
                <small>PERSONALISED COMFORT</small>
                <h3>A customised GADDA Pro</h3>
                <p>
                  A family member experiencing back discomfort
                  had specific sleeping requirements following
                  medical advice. GADDA customised a Pro mattress
                  around those requirements, and the user
                  reported finding the customisation helpful.
                </p>
                <ul>
                  <li>Individual sleeping requirements</li>
                  <li>Customised GADDA Pro construction</li>
                </ul>
                <hr />
                <b>GADDA Pro user</b>
                <p>
                  <small>
                    Family feedback. Identity withheld.
                  </small>
                </p>
                <Link className="g-link"
                  href="/mattresses/gadda-pro">
                  Explore GADDA Pro
                </Link>
              </article>
            </div>

            <p className="g-note" style={{marginTop: 24}}>
              Individual experiences vary. These accounts
              are not evidence of medical treatment,
              accelerated muscle recovery or guaranteed outcomes.
            </p>
          </div>
        </section>

        <section className="g-section">
          <div className="g-wrap">
            <h2 className="g-h2">Customer reviews</h2>
          </div>
          <Reviews reviews={reviews}
            limit={200} heading={false} />
        </section>

        <section className="g-section g-section--cream">
          <div className="g-wrap">
            <h2 className="g-h2">
              Know exactly what you are sleeping on.
            </h2>
            <p className="g-lede">
              Compare the published construction and current
              specifications of every GADDA mattress.
            </p>

            <div style={{
              display: "grid",
              gridTemplateColumns:
                "repeat(auto-fit, minmax(min(100%, 280px), 1fr))",
              gap: 24,
              marginTop: 32
            }}>
              {models.map(product => (
                <article key={product.slug} style={{
                  background: "#fff",
                  border: "1px solid #d9d5cc",
                  borderRadius: 16,
                  padding: 24
                }}>
                  <h3>{product.name}</h3>
                  <dl>
                    <dt><b>Starting price</b></dt>
                    <dd>{money(product.basePrice)}</dd>

                    <dt><b>Firmness</b></dt>
                    <dd>{product.firmness}</dd>

                    <dt><b>Available thicknesses</b></dt>
                    <dd>
                      {product.heights.map(h =>
                        h.label).join(", ")}
                    </dd>

                    <dt><b>Published construction</b></dt>
                    <dd>
                      {product.layers.map(layer =>
                        [layer.name, layer.material, layer.density]
                          .filter(Boolean).join(" — ")
                      ).join("; ")}
                    </dd>
                  </dl>

                  <p><small>
                    Final price and construction depend
                    on the selected configuration.
                  </small></p>

                  <Link className="g-btn g-btn--orange"
                    href={`/mattresses/${product.slug}`}>
                    Explore {product.name}
                  </Link>
                </article>
              ))}
            </div>

            <div className="g-prose" style={{marginTop: 32}}>
              <h3>{BUSINESS.trialNights}-night mattress trial</h3>
              <p>
                Review the published eligibility and return
                conditions before purchasing.
                {" "}
                <Link href="/policies/trial">Trial policy</Link>
              </p>

              <h3>Delivery eligibility</h3>
              <p>
                Check your six-digit PIN code on the product
                page before ordering.
              </p>
            </div>

            <Link className="g-btn g-btn--ghost"
              href="/compare">
              Compare all GADDA mattresses
            </Link>
          </div>
        </section>
        <HelpStrip />
      </main>
      <Footer />
    </>
  );
}
