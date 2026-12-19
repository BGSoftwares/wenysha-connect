import { Link } from "react-router-dom";
import { ArrowRight, Bell, BookOpen, GraduationCap, Image, Mail } from "lucide-react";
import { Layout } from "@/components/layout/Layout";
import HeroCarousel from "@/components/home/HeroCarousel";
import PhotoCarouselSection from "@/components/home/PhotoCarouselSection";
import AdmissionsSection from "@/components/home/AdmissionsSection";
import SchoolInformationPosters from "@/components/public/SchoolInformationPosters";
import SchoolCommunitySection from "@/components/public/SchoolCommunitySection";
import SchoolHighlightsSection from "@/components/public/SchoolHighlightsSection";
import PrivacyPolicyBanner from "@/components/home/PrivacyPolicyBanner";
import PrincipalRemarksSection from "@/components/public/PrincipalRemarksSection";
import SchoolStructureSection from "@/components/home/SchoolStructureSection";
import HomePurposeSection from "@/components/home/HomePurposeSection";
import Reveal from "@/components/motion/Reveal";
import GetAppButton from "@/components/GetAppButton";
import TiltCard from "@/components/motion/TiltCard";
import CountUp from "@/components/motion/CountUp";

const quickLinks = [
  { icon: GraduationCap, title: "Admissions", description: "Enrolment details & US$ 200/term fees", path: "/admissions" },
  { icon: BookOpen, title: "Academics", description: "ZIMSEC results & curriculum pathways", path: "/academics" },
  { icon: GraduationCap, title: "Primary School", description: "ECD A to Grade 7: classes, gallery & enrolment", path: "/primary" },
  { icon: Image, title: "Gallery", description: "View campus & learner photographs", path: "/gallery" },
  { icon: Bell, title: "Announcements", description: "Official school notices & updates", path: "/announcements" },
  { icon: Mail, title: "Contact", description: "Campus location & office hours", path: "/contact" },
];

const stats = [
  { value: "74.5%", label: "2025 ZIMSEC Pass Rate", color: "text-[#10264f]" },
  { value: "US$ 200", label: "Tuition Per Term", color: "text-[#c51f67]" },
  { value: "Form 1 - 4", label: "Secondary Curriculum", color: "text-[#10264f]" },
  { value: "100%", label: "Christian Values & Faith", color: "text-[#d4a017]" },
];

const Index = () => (
  <Layout>
    {/* Gateway High Hero Carousel Scaling & Size */}
    <section className="relative min-h-[600px] md:h-[92vh] w-full flex items-center justify-center overflow-hidden" aria-label="Able God Group of Schools photographs">
      <HeroCarousel />
    </section>

    {/* Gateway High Floating Stats Card Banner */}
    <section className="relative z-20 mt-0 lg:-mt-12 mb-6 sm:mb-10">
      <div className="container mx-auto px-4">
        <TiltCard max={3} className="bg-white rounded-2xl shadow-2xl border border-[#dedbe3] overflow-hidden">
          <div className="grid grid-cols-2 md:grid-cols-4">
            {stats.map((stat, i) => (
              <div
                key={stat.label}
                className={`text-center py-7 sm:py-8 px-4 ${
                  i < 3 ? "border-r border-[#dedbe3]" : ""
                } ${i >= 2 ? "border-t md:border-t-0 border-[#dedbe3]" : ""}`}
              >
                <div className={`tilt-lift font-serif text-3xl sm:text-4xl md:text-5xl font-bold ${stat.color} mb-1.5`}>
                  <CountUp value={stat.value} />
                </div>
                <div className="text-[11px] sm:text-xs font-semibold uppercase tracking-widest text-[#5e5873]">
                  {stat.label}
                </div>
              </div>
            ))}
          </div>
        </TiltCard>
      </div>
    </section>

    <Reveal><SchoolHighlightsSection /></Reveal>

    <Reveal><PrincipalRemarksSection /></Reveal>

    <Reveal><HomePurposeSection /></Reveal>

    {/* Gateway High Full-Width Campus Photo Carousel */}
    <Reveal><PhotoCarouselSection /></Reveal>

    <Reveal><SchoolStructureSection /></Reveal>

    <Reveal>
      <section className="bg-white py-12" aria-labelledby="home-primary-title">
        <div className="container mx-auto max-w-5xl px-4">
          <div className="flex flex-col gap-5 rounded-2xl bg-gradient-to-r from-[#10264f] to-[#c51f67] p-7 text-white md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-white/80">New · Early years to Grade 7</p>
              <h2 id="home-primary-title" className="mt-1 font-serif text-3xl font-black">Our Primary School</h2>
              <p className="mt-2 max-w-xl text-white/90">ECD A, ECD B and Grades 1 to 7 now have their own page, gallery and portal sign-in.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to="/primary" className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-bold text-[#10264f] transition hover:bg-white/90">Visit the Primary School <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
              <Link to="/gallery" className="inline-flex items-center gap-2 rounded-lg bg-white/15 px-5 py-3 text-sm font-bold transition hover:bg-white/25">Primary gallery</Link>
            </div>
          </div>
        </div>
      </section>
    </Reveal>

    <Reveal><SchoolInformationPosters sections={["mission-vision"]} /></Reveal>

    <Reveal><SchoolCommunitySection /></Reveal>

    <Reveal><AdmissionsSection /></Reveal>

    <Reveal><PrivacyPolicyBanner /></Reveal>

    <section className="bg-[#10264f] py-10 text-white">
      <div className="container mx-auto flex flex-col items-center justify-between gap-5 px-4 text-center md:flex-row md:text-left">
        <div>
          <h2 className="font-heading text-2xl font-bold">Take the portal with you</h2>
          <p className="mt-1 max-w-xl text-white/80">Install the Able God Group of Schools app on your Android phone, iPhone, Windows laptop or Linux computer to check results, fees and notices in one tap.</p>
        </div>
        <GetAppButton alwaysLabel className="border-[#d4a017] bg-[#d4a017] px-6 py-3 text-sm text-[#10264f] hover:bg-[#e0b030]" />
      </div>
    </section>

    <section className="bg-[#f3f1f5] py-16 md:py-20">
      <div className="container mx-auto px-4">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#c51f67]">Able God Group of Schools</p>
            <h2 className="mt-2 font-serif text-3xl font-black uppercase tracking-wide text-[#10264f]">Explore the Website</h2>
          </div>
          <Link to="/about" className="inline-flex items-center gap-2 font-semibold text-[#10264f] hover:text-[#c51f67]">
            About the school <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {quickLinks.map((item, index) => (
            <Reveal key={item.path} delay={index * 70} className="h-full">
            <TiltCard as={Link} to={item.path} className="group h-full rounded-xl border border-[#dedbe3] bg-white p-6 shadow-sm hover:border-[#c51f67]/40 hover:shadow-xl flex flex-col justify-between">
              <div>
                <span className="tilt-lift mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#10264f] text-white transition group-hover:bg-[#c51f67]">
                  <item.icon className="h-5 w-5" />
                </span>
                <h3 className="text-lg font-bold text-[#10264f]">{item.title}</h3>
                <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{item.description}</p>
              </div>
              <div className="mt-4 pt-2 flex items-center gap-1 text-xs font-semibold text-[#c51f67] opacity-0 group-hover:opacity-100 transition-opacity">
                <span>View</span>
                <ArrowRight className="h-3 w-3" />
              </div>
            </TiltCard>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  </Layout>
);

export default Index;
