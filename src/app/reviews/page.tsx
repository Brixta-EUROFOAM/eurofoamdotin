import type { Metadata } from "next";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Reviews from "@/components/store/Reviews";
import HelpStrip from "@/components/store/HelpStrip";
import { getStoreData } from "@/lib/store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "GADDA Mattress Customer Reviews",
  description: "Explore customer experiences with GADDA Regular, GADDA Pro and GADDA Ultimate mattresses.",
  alternates: { canonical: "/reviews" },
};

const experiences = [
  {
    "id": 1,
    "author": "Rohit Goswami",
    "title": "Comfort after gym sessions",
    "body": "An early user who regularly trains at the gym reported finding the mattress helpful for resting comfortably after exercise.",
    "model": "",
    "relationship": "friend",
    "approved": true
  },
  {
    "id": 2,
    "author": "Pinku Dutta",
    "title": "Customised for individual comfort",
    "body": "A user with specific sleeping requirements found their customised GADDA Pro helpful. The mattress was adapted around their individual needs.",
    "model": "pro",
    "relationship": "family",
    "approved": true
  },
  {
    "id": 3,
    "author": "Chandan",
    "title": "Post-workout comfort",
    "body": "After a heavy workout, I just want to come home and rest comfortably. The GADDA mattress has been good for that.",
    "model": "pro",
    "relationship": "customer",
    "approved": true
  },
  {
    "id": 5,
    "author": "Dipumoni Sarmah",
    "title": "After a heavy workout",
    "body": "Being physically active, I appreciate having a comfortable mattress to unwind on at the end of the day.",
    "model": "pro",
    "relationship": "friend",
    "approved": true
  },
  {
    "id": 7,
    "author": "Chinmoyee",
    "title": "Recovery Help",
    "body": "Cramps gets better addressed with better sleep position",
    "model": "pro",
    "relationship": "customer",
    "approved": true
  },
  {
    "id": 8,
    "author": "Nayanmoni",
    "title": "Honest Pricings",
    "body": "Pricings matter to me alot, but not just the rate but the fair reason behind it. This company is quite impressive to live up to those honesty standards.. Will recommend to more of my friends for sure",
    "model": "ultimate",
    "relationship": "customer",
    "approved": true
  },
  {
    "id": 9,
    "author": "Viraj Lahkar",
    "title": "Had to write a review myself",
    "body": "Companies usually send pop ups to you for reviews but, here I am on my own for one. I really love this mattress. Very comfy and supporting!! I needed it all my life",
    "model": "ultimate",
    "relationship": "customer",
    "approved": true
  },
  {
    "id": 10,
    "author": "Dhritishmita",
    "title": "Carefully made, goes with my bedroom walls and beddings",
    "body": "Its very hard for something to go with your bedroom walls and your bedding frame these days, Traditional cotton filled mattresses sink down and looks bad asthetic. This one so far fits so well and blends perfect with my bedding and walls! Thank you!!",
    "model": "pro",
    "relationship": "customer",
    "approved": true
  },
  {
    "id": 11,
    "author": "Dikshita Sarmah",
    "title": "Sleep Isolation",
    "body": "You know sleep isolation? Yess its usually very expensive and gimicky! NOT WITH THIS ONE",
    "model": "pro",
    "relationship": "customer",
    "approved": true
  },
  {
    "id": 12,
    "author": "Barnali",
    "title": "My go-to place to unwind",
    "body": "I never liked going to bed so much after a hectic day, I was more of a couch person. This new mattress has made me change my ways and now I belong more in bed than anywhere",
    "model": "pro",
    "relationship": "customer",
    "approved": true
  },
  {
    "id": 13,
    "author": "Ranjita",
    "title": "Active Lifestyle made comfier",
    "body": "You know gyms are only effective if you recover better, So gadda helps you in doing exactly that! Thanks",
    "model": "ultimate",
    "relationship": "customer",
    "approved": true
  },
  {
    "id": 14,
    "author": "Moni Bhaskar",
    "title": "Comfortable after a tiring day",
    "body": "I always needed a mattress specified for an athele type of a person. Finally I got one with this Gadda. Enjoying eversince!",
    "model": "pro",
    "relationship": "customer",
    "approved": true
  },
  {
    "id": 15,
    "author": "Himangshu",
    "title": "A thoughtful approach to comfort",
    "body": "Comfort matters and is subject to how customised you can make it. The special relationship support helps you in that exactly!! Customised for me, just like I asked them as per my needs",
    "model": "pro",
    "relationship": "customer",
    "approved": true
  },
  {
    "id": 16,
    "author": "Sanghamitra",
    "title": "Comfortable without the hype",
    "body": "I always lose interest in something whenever there's a hype about something. Thankfully this has made it easier for me accept and it promises me everything without any of the fake hype...",
    "model": "pro",
    "relationship": "customer",
    "approved": true
  },
  {
    "id": 17,
    "author": "Pranjal",
    "title": "Makes it easier to clean",
    "body": "Mattresses have always been difficult to clean, This one is much easier plus you get to wash it with a damp cloth without even leaving any soapy damn smell.",
    "model": "pro",
    "relationship": "customer",
    "approved": true
  },
  {
    "id": 18,
    "author": "DEBANGA KALITA",
    "title": "You find it difficult to trust mattresses online",
    "body": "EVEN THO, people dont trust online here in Guwahati so much This one allows you to feel the mattress without much of a hassel with their on point imagery and they even call you if you are stuck at somewhere! Thanks!",
    "model": "pro",
    "relationship": "customer",
    "approved": true
  },
  {
    "id": 19,
    "author": "Arup",
    "title": "Ortho Help from gadda",
    "body": "Everyone claims the ortho mattresses being good. With this one I can actually tell it works cuz of the right positioning in the bedding frame and my posture replying to it. Thanks!",
    "model": "pro",
    "relationship": "customer",
    "approved": true
  },
  {
    "id": 20,
    "author": "Debajit Chaliha",
    "title": "Great",
    "body": "Its great.",
    "model": "ultimate",
    "relationship": "friend",
    "approved": true
  }
];

export default async function ReviewsPage() {
  const { reviews } = await getStoreData();

  return (
    <>
      <Header />
      <main id="main">

        <header className="g-page-head">
          <div className="g-wrap">
            <nav aria-label="Breadcrumb">
              <ol className="g-crumbs">
                <li><Link href="/">Home</Link></li>
                <li aria-current="page">Reviews</li>
              </ol>
            </nav>
            <h1 className="g-h1">Customer Reviews</h1>
            <p className="g-lede">
              Real experiences with GADDA mattresses.
            </p>
          </div>
        </header>

        <section style={{padding: "24px 0 60px"}}>
          <div className="g-wrap">
            <div style={{
              display: "grid",
              gridTemplateColumns:
                "repeat(auto-fit, minmax(min(100%, 290px), 1fr))",
              gap: 18,
              alignItems: "stretch"
            }}>

              {experiences.map(review => (
                <article key={review.id} style={{
                  display: "flex",
                  flexDirection: "column",
                  padding: 24,
                  border: "1px solid #e4e2dd",
                  background: "#fff",
                  borderRadius: 12,
                  gap: 12
                }}>

                  <div style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12
                  }}>

                    <span aria-hidden="true" style={{
                      width: 42,
                      height: 42,
                      flexShrink: 0,
                      borderRadius: "50%",
                      background: "#eeeae2",
                      display: "grid",
                      placeItems: "center",
                      fontWeight: 600
                    }}>
                      {review.author.charAt(0).toUpperCase()}
                    </span>

                    <div>
                      <strong>{review.author}</strong>
                      {review.relationship !== "customer" && (
                        <p style={{
                          fontSize: 12,
                          color: "#777",
                          margin: 0
                        }}>
                          {review.relationship === "family"
                            ? "Family feedback"
                            : "Friend of the business"}
                        </p>
                      )}
                    </div>

                  </div>

                  <h2 style={{
                    fontSize: 18,
                    fontWeight: 600,
                    lineHeight: 1.4,
                    margin: 0
                  }}>
                    {review.title}
                  </h2>

                  <p style={{
                    fontSize: 14,
                    lineHeight: 1.8,
                    flex: 1,
                    margin: 0,
                    color: "#454545"
                  }}>
                    {review.body}
                  </p>

                  <div style={{
                    paddingTop: 12,
                    borderTop: "1px solid #eee"
                  }}>
                    <Link
                      className="g-link"
                      href={review.model
                        ? `/mattresses/gadda-${review.model}`
                        : "/mattresses"}
                    >
                      {review.model
                        ? `GADDA ${review.model.charAt(0).toUpperCase()}${review.model.slice(1)}`
                        : "GADDA Mattresses"}
                    </Link>
                  </div>

                </article>
              ))}

            </div>
          </div>
        </section>

        {reviews.length > 0 && (
          <Reviews reviews={reviews}
            limit={200} heading={false} />
        )}

        <HelpStrip />
      </main>
      <Footer />
    </>
  );
}
