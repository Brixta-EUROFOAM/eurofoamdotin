import Link from "next/link";
import type { Mattress } from "@/lib/catalog";
import { money } from "@/lib/catalog";
import { BUSINESS } from "@/lib/business";
import JsonLd from "@/components/store/JsonLd";
import { faqLd } from "@/lib/seo";

export default function LocalAnswers({
  product, nonce
}: {
  product?: Mattress;
  nonce?: string;
}) {
  const layers = product?.layers.map(l =>
    [l.name, l.material, l.thickness, l.density]
      .filter(Boolean).join(", ")
  ) ?? [];

  const questions = product ? [
    {
      q: `What is the ${product.name} mattress?`,
      a: `${product.name} is a GADDA mattress with ${product.layers.length} listed layers. Its published firmness is ${product.firmness.toLowerCase()}, with thickness options of ${product.heights.map(h => h.label).join(" and ")}.`
    },
    {
      q: `What is the price of ${product.name}?`,
      a: `${product.name} starts at ${money(product.basePrice)} for the smallest listed standard configuration. The final GST-inclusive price depends on dimensions, thickness and optional upgrades. Check delivery eligibility using your PIN code.`
    },
    {
      q: `What materials are inside ${product.name}?`,
      a: `The published construction is ${layers.join("; ")}. Check the selected configuration for any optional changes to the layer stack.`
    },
    {
      q: `How does ${product.name} compare with other mattresses?`,
      a: `Compare mattresses using identical length, width and thickness, delivered price, published foam densities, firmness, warranty and return terms. Undisclosed specifications should not be assumed equivalent.`
    },
    {
      q: `Does ${product.name} have a mattress trial?`,
      a: `GADDA publishes a ${BUSINESS.trialNights}-night trial, subject to the published eligibility and return conditions. Read the trial policy before ordering.`
    }
  ] : [
    {
      q: "What mattresses does GADDA sell?",
      a: "GADDA sells Regular, Pro and Ultimate mattresses online. Compare their published foam construction, firmness, dimensions and prices before choosing."
    },
    {
      q: "How much does a GADDA mattress cost?",
      a: "The price depends on the mattress model, exact bed dimensions, thickness and selected upgrades. The mattress price comparison and product configurators display catalogue-driven prices."
    },
    {
      q: "Which mattress size should I buy?",
      a: "Measure the inside length and width of your bed frame. Compare the actual dimensions rather than relying only on Single, Double, Queen or King size labels."
    }
  ];

  return (
    <section className="g-section"
      aria-label="Mattress buying questions">
      <JsonLd nonce={nonce} data={faqLd(questions)} />
      <div className="g-wrap g-prose"
        style={{ maxWidth: 920 }}>
        {questions.map(({ q, a }) => (
          <div key={q}>
            <h2>{q}</h2>
            <p>{a}</p>
          </div>
        ))}
        <p>
          <Link href="/mattresses/prices">Mattress prices</Link>
          {" · "}
          <Link href="/size-guide">Size guide</Link>
          {" · "}
          <Link href="/compare">Compare GADDA mattresses</Link>
          {" · "}
          <Link href="/alternatives">Compare other brands</Link>
          {" · "}
          <Link href="/policies/trial">Trial terms</Link>
        </p>
      </div>
    </section>
  );
}
