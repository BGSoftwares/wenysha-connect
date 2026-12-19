import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BookOpenCheck, Image as ImageIcon, MapPin, Phone, ShieldCheck, UsersRound, Sprout, LogIn } from "lucide-react";
import { Layout } from "@/components/layout/Layout";
import { api } from "@/lib/api";
import { schoolContact } from "@/lib/schoolContact";

type PublishedGalleryItem = { id: number; title: string; category: string; image_url: string; description?: string };

const classes = [
  { name: "ECD A", note: "First steps in learning through play, songs and stories." },
  { name: "ECD B", note: "Getting ready for Grade 1: letters, numbers and routines." },
  { name: "Grades 1 – 3", note: "Reading, writing and number work built on solid basics." },
  { name: "Grades 4 – 6", note: "Growing confidence across all subjects and in the arts and sport." },
  { name: "Grade 7", note: "Final primary year, with a preparation programme for Form 1." },
];

const reasons = [
  { icon: ShieldCheck, title: "Safe and nurturing", text: "A safe, caring environment where every child is known by name." },
  { icon: UsersRound, title: "Caring teachers", text: "Qualified and experienced teachers who work closely with parents." },
  { icon: BookOpenCheck, title: "Strong foundations", text: "A solid academic start and all-round development." },
];

const rows = (response: PublishedGalleryItem[] | { results?: PublishedGalleryItem[] }) =>
  Array.isArray(response) ? response : response.results ?? [];

const PrimarySchool = () => {
  const { data: photos = [] } = useQuery({
    queryKey: ["public-gallery", "primary"],
    queryFn: async () => rows(await api.get<PublishedGalleryItem[] | { results?: PublishedGalleryItem[] }>("/content/gallery/", {
      show_on_homepage: "false",
      item_type: "image",
    })),
    retry: false,
    staleTime: 60_000,
    select: (items) => items.filter((item) => item.category === "Primary School Gallery" || /primary|junior|ecd/i.test(item.category)).slice(0, 4),
  });

  return (
    <Layout>
      <section className="bg-gradient-to-br from-[#10264f] via-[#1d3565] to-[#351d50] py-16 text-white md:py-24" aria-labelledby="primary-title">
        <div className="container mx-auto max-w-5xl px-4">
          <p className="text-sm font-extrabold uppercase tracking-[0.2em] text-[#ed2b78]">Able God Group of Schools</p>
          <h1 id="primary-title" className="mt-2 font-serif text-4xl font-black sm:text-5xl">Primary School</h1>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-white/85">
            Early childhood development and Grades 1 to 7: a safe place to learn, grow in faith and build the foundations for secondary school.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/contact" className="inline-flex items-center gap-2 rounded-lg bg-[#c51f67] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#a71955]">Enquire about enrolment <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
            <Link to="/gallery" className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-5 py-3 text-sm font-bold transition hover:bg-white/20"><ImageIcon className="h-4 w-4" aria-hidden="true" />Primary gallery</Link>
          </div>
        </div>
      </section>

      <section className="bg-[#f5f3f7] py-14" aria-labelledby="primary-classes">
        <div className="container mx-auto max-w-5xl px-4">
          <h2 id="primary-classes" className="font-serif text-3xl font-black text-[#10264f]">Our classes</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {classes.map((item) => (
              <article key={item.name} className="rounded-2xl border border-[#10264f]/10 bg-white p-5 shadow-sm">
                <h3 className="font-serif text-xl font-black text-[#10264f]">{item.name}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#575264]">{item.note}</p>
              </article>
            ))}
            <Link to="/announcements" className="group flex flex-col justify-between rounded-2xl border border-[#c51f67]/25 bg-white p-5 shadow-sm transition hover:border-[#c51f67]/60">
              <div>
                <h3 className="font-serif text-xl font-black text-[#10264f]">Grade 7 to Form 1</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#575264]">Our free preparation programme: Maths, English, Science and study habits.</p>
              </div>
              <span className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-[#c51f67]">See the notice <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" aria-hidden="true" /></span>
            </Link>
          </div>
        </div>
      </section>

      <section className="py-14" aria-labelledby="primary-why">
        <div className="container mx-auto max-w-5xl px-4">
          <h2 id="primary-why" className="font-serif text-3xl font-black text-[#10264f]">Why families choose us</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {reasons.map(({ icon: Icon, title, text }) => (
              <article key={title} className="flex gap-3 rounded-xl border border-[#10264f]/10 bg-white p-4">
                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#c51f67]" aria-hidden="true" />
                <div><h3 className="text-sm font-extrabold text-[#10264f]">{title}</h3><p className="mt-1 text-xs leading-relaxed text-[#575264]">{text}</p></div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {photos.length > 0 && (
        <section className="bg-[#f5f3f7] py-14" aria-labelledby="primary-photos">
          <div className="container mx-auto max-w-5xl px-4">
            <div className="flex items-end justify-between gap-4">
              <h2 id="primary-photos" className="font-serif text-3xl font-black text-[#10264f]">Life in our Primary School</h2>
              <Link to="/gallery" className="text-sm font-bold text-[#c51f67] hover:underline">See all photos</Link>
            </div>
            <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
              {photos.map((photo) => (
                <img key={photo.id} src={photo.image_url} alt={photo.description || photo.title} loading="lazy" className="aspect-square w-full rounded-xl object-cover" />
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="py-14" aria-labelledby="primary-contact">
        <div className="container mx-auto grid max-w-5xl gap-6 px-4 md:grid-cols-2">
          <div className="rounded-2xl bg-[#10264f] p-6 text-white">
            <h2 id="primary-contact" className="font-serif text-2xl font-bold">Visit or call us</h2>
            <div className="mt-4 flex flex-col gap-2">
              {schoolContact.phones.map((phone) => (
                <a key={phone.href} href={phone.href} className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-sm font-semibold transition hover:bg-[#c51f67]"><Phone className="h-4 w-4" aria-hidden="true" />{phone.label}</a>
              ))}
              <p className="mt-2 inline-flex items-center gap-2 text-sm text-white/85"><MapPin className="h-4 w-4" aria-hidden="true" />{schoolContact.address}</p>
            </div>
          </div>
          <div className="rounded-2xl border border-[#10264f]/10 bg-white p-6">
            <h2 className="font-serif text-2xl font-bold text-[#10264f]">Primary parents and staff</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#575264]">Fees, results, notices and attendance for Primary School learners are in the portal. On the sign-in page, choose <strong>Primary School</strong>.</p>
            <Link to="/portal" className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#c51f67] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#a71955]"><LogIn className="h-4 w-4" aria-hidden="true" />Go to the portal</Link>
            <p className="mt-3 inline-flex items-center gap-2 text-xs text-[#575264]"><Sprout className="h-4 w-4 text-[#c51f67]" aria-hidden="true" />Teaching the truth, training the mind, transforming lives.</p>
          </div>
        </div>
      </section>
    </Layout>
  );
};

export default PrimarySchool;
