import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import g1 from "@/assets/IMG_6134.jpg";
import g2 from "@/assets/IMG_6135.jpg";
import g3 from "@/assets/IMG_6136.jpg";
import g4 from "@/assets/IMG_6137.jpg";
import g5 from "@/assets/IMG_6138.jpg";
import g6 from "@/assets/IMG_6139.jpg";
import g7 from "@/assets/IMG_6140.jpg";
import g8 from "@/assets/IMG_6141.jpg";
import g9 from "@/assets/IMG_6142.jpg";
import g10 from "@/assets/IMG_6143.jpg";
import g11 from "@/assets/IMG_6144.jpg";
import g12 from "@/assets/IMG_6145.jpg";
import communityGroup1 from "@/assets/new-school-media/school-community-group-1.jpeg";
import communityGroup2 from "@/assets/new-school-media/school-community-group-2.jpeg";
import communityGroup3 from "@/assets/new-school-media/school-community-group-3.jpeg";
import communityGroup4 from "@/assets/new-school-media/school-community-group-4.jpeg";
import preparationProgram from "@/assets/new-school-media/grade7-form1-preparation.jpeg";
import communityGathering from "@/assets/new-school-media/school-community-gathering.jpeg";
import groupOfSchools from "@/assets/new-school-media/group-of-schools-flyer.jpeg";
import schoolAssembly from "@/assets/new-school-media/school-assembly.jpeg";
import examWishesShirt from "@/assets/new-school-media/exam-wishes-shirt.jpeg";
import communityCelebration from "@/assets/new-school-media/school-community-celebration.jpeg";
import novemberExams from "@/assets/new-school-media/november-2026-exams-poster.jpeg";
import funDay01 from "@/assets/new-school-media/gallery-01.jpg";
import funDay02 from "@/assets/new-school-media/gallery-02.jpg";
import funDay03 from "@/assets/new-school-media/gallery-03.jpg";
import funDay04 from "@/assets/new-school-media/gallery-04.jpg";
import funDay05 from "@/assets/new-school-media/gallery-05.jpg";
import funDay06 from "@/assets/new-school-media/gallery-06.jpg";
import funDay07 from "@/assets/new-school-media/gallery-07.jpg";
import funDay08 from "@/assets/new-school-media/gallery-08.jpg";
import funDay09 from "@/assets/new-school-media/gallery-09.jpg";
import funDay10 from "@/assets/new-school-media/gallery-10.jpg";
import funDay11 from "@/assets/new-school-media/gallery-11.jpg";
import funDay12 from "@/assets/new-school-media/gallery-12.jpg";
import funDay13 from "@/assets/new-school-media/gallery-13.jpg";
import funDay14 from "@/assets/new-school-media/gallery-14.jpg";
import funDay15 from "@/assets/new-school-media/gallery-15.jpg";
import funDay16 from "@/assets/new-school-media/gallery-16.jpg";
import funDay17 from "@/assets/new-school-media/gallery-17.jpg";
import funDay18 from "@/assets/new-school-media/gallery-18.jpg";
import funDay19 from "@/assets/new-school-media/gallery-19.jpg";
import funDay20 from "@/assets/new-school-media/gallery-20.jpg";
import funDay21 from "@/assets/new-school-media/gallery-21.jpg";
import funDay22 from "@/assets/new-school-media/gallery-22.jpg";
import funDay23 from "@/assets/new-school-media/gallery-23.jpg";
import funDay24 from "@/assets/new-school-media/gallery-24.jpg";
import funDay25 from "@/assets/new-school-media/gallery-25.jpg";
import funDay26 from "@/assets/new-school-media/gallery-26.jpg";
import funDay27 from "@/assets/new-school-media/gallery-27.jpg";
import funDay28 from "@/assets/new-school-media/gallery-28.jpg";
import funDay29 from "@/assets/new-school-media/gallery-29.jpg";
import funDay30 from "@/assets/new-school-media/gallery-30.jpg";
import funDay31 from "@/assets/new-school-media/gallery-31.jpg";
import funDay32 from "@/assets/new-school-media/gallery-32.jpg";
import funDay33 from "@/assets/new-school-media/gallery-33.jpg";
import funDay34 from "@/assets/new-school-media/gallery-34.jpg";
import funDay35 from "@/assets/new-school-media/gallery-35.jpg";
import funDay36 from "@/assets/new-school-media/gallery-36.jpg";
import funDay37 from "@/assets/new-school-media/gallery-37.jpg";
import funDay38 from "@/assets/new-school-media/gallery-38.jpg";
import funDay39 from "@/assets/new-school-media/gallery-39.jpg";
import funDay40 from "@/assets/new-school-media/gallery-40.jpg";
import funDay41 from "@/assets/new-school-media/gallery-41.jpg";
import funDay42 from "@/assets/new-school-media/gallery-42.jpg";
import funDay43 from "@/assets/new-school-media/gallery-43.jpg";
import funDay44 from "@/assets/new-school-media/gallery-44.jpg";
import funDay45 from "@/assets/new-school-media/gallery-45.jpg";
import funDay46 from "@/assets/new-school-media/gallery-46.jpg";
import funDay47 from "@/assets/new-school-media/gallery-47.jpg";
import funDay48 from "@/assets/new-school-media/gallery-48.jpg";
import funDay49 from "@/assets/new-school-media/gallery-49.jpg";
import funDay50 from "@/assets/new-school-media/gallery-50.jpg";
import funDay51 from "@/assets/new-school-media/gallery-51.jpg";
import funDay52 from "@/assets/new-school-media/gallery-52.jpg";
import funDay53 from "@/assets/new-school-media/gallery-53.jpg";
import funDay54 from "@/assets/new-school-media/gallery-54.jpg";
import funDay55 from "@/assets/new-school-media/gallery-55.jpg";
import funDay56 from "@/assets/new-school-media/gallery-56.jpg";
import funDay57 from "@/assets/new-school-media/gallery-57.jpg";
import funDay58 from "@/assets/new-school-media/gallery-58.jpg";
import funDay59 from "@/assets/new-school-media/gallery-59.jpg";
import funDay60 from "@/assets/new-school-media/gallery-60.jpg";
import funDay61 from "@/assets/new-school-media/gallery-61.jpg";
import funDay62 from "@/assets/new-school-media/gallery-62.jpg";
import funDay63 from "@/assets/new-school-media/gallery-63.jpg";
import funDay64 from "@/assets/new-school-media/gallery-64.jpg";
import funDay65 from "@/assets/new-school-media/gallery-65.jpg";
import funDay66 from "@/assets/new-school-media/gallery-66.jpg";
import funDay67 from "@/assets/new-school-media/gallery-67.jpg";
import funDay68 from "@/assets/new-school-media/gallery-68.jpg";
import { Link } from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import { Image, X } from "lucide-react";
import { api } from "@/lib/api";

type GalleryCategory = "School Photos" | "School Posters & Designs" | "Primary School Gallery";
type GalleryItem = {
  id: number;
  src: string;
  category: GalleryCategory;
  title: string;
  alt: string;
  isPoster?: boolean;
};

type PublishedGalleryItem = {
  id: number;
  title: string;
  category: string;
  item_type: string;
  image_url: string;
  description?: string;
};

const getRows = (response: PublishedGalleryItem[] | { results?: PublishedGalleryItem[] }) =>
  Array.isArray(response) ? response : response.results ?? [];

const PRIMARY_GALLERY = "Primary School Gallery" as const;
const categories = ["All", "School Photos", "School Posters & Designs", PRIMARY_GALLERY];

const galleryItems: GalleryItem[] = [
  ...[
    { src: g1, alt: "Able God Group of Schools learners and school activities" },
    { src: g2, alt: "Learners at Able God Group of Schools" },
    { src: g3, alt: "Able God Group of Schools school community" },
    { src: g4, alt: "Able God Group of Schools learners in uniform" },
    { src: g5, alt: "School event at Able God Group of Schools" },
    { src: g6, alt: "Able God Group of Schools learners and teachers" },
    { src: g7, alt: "Able God Group of Schools school gathering" },
    { src: g8, alt: "Able God Group of Schools learners" },
    { src: g9, alt: "Able God Group of Schools school event" },
    { src: g10, alt: "Able God Group of Schools learners and staff" },
    { src: g11, alt: "Able God Group of Schools celebration" },
    { src: g12, alt: "Able God Group of Schools community" },
  ].map((item, index) => ({
    ...item,
    category: "School Photos" as const,
    title: `Able God Group of Schools photograph ${String(index + 1).padStart(2, "0")}`,
  })),
  ...[
    {
      src: communityGroup1,
      title: "Able God Group of Schools community",
      alt: "Able God Group of Schools learners and staff gathered outdoors for a group photograph",
    },
    {
      src: communityGroup2,
      title: "Learners and staff together",
      alt: "Able God Group of Schools learners and teachers standing together in school uniform",
    },
    {
      src: communityGroup3,
      title: "A school community gathering",
      alt: "Staff and learners gathered together in navy and pink uniforms",
    },
    {
      src: communityGroup4,
      title: "School gathering",
      alt: "Able God Group of Schools students and staff gathered outdoors",
    },
  ].map((item) => ({ ...item, category: "School Photos" as const })),
  {
    src: preparationProgram,
    category: "School Posters & Designs" as const,
    title: "Grade 7 to Form 1 Preparation Programme",
    alt: "Able God Group of Schools flyer for the free Grade 7 to Form 1 preparation programme, 12 October to December 2026",
    isPoster: true,
  },
  {
    src: communityGathering,
    category: "School Photos" as const,
    title: "Able God Group of Schools Community",
    alt: "Able God Group of Schools staff and community members gathered outdoors",
  },
  {
    src: groupOfSchools,
    category: "School Posters & Designs" as const,
    title: "Able God Group of Schools",
    alt: "Able God Group of Schools flyer featuring Able God Junior and Able God Group of Schools",
    isPoster: true,
  },
  {
    src: schoolAssembly,
    category: "School Photos" as const,
    title: "School Assembly",
    alt: "Able God Group of Schools learners gathered in navy and pink uniforms",
  },
  {
    src: examWishesShirt,
    category: "School Posters & Designs" as const,
    title: "Best Wishes in Your Exams T-shirt",
    alt: "Navy Able God Group of Schools T-shirt design wishing learners success in their exams",
    isPoster: true,
  },
  {
    src: communityCelebration,
    category: "School Photos" as const,
    title: "School Community Gathering",
    alt: "Able God Group of Schools staff and community members together outdoors",
  },
  {
    src: novemberExams,
    category: "School Posters & Designs" as const,
    title: "November 2026 Exams",
    alt: "Best wishes in your exams, Class of November 2026 poster",
    isPoster: true,
  },
  {
    src: funDay01,
    category: "School Photos" as const,
    title: "Sports day smiles",
    alt: "Able God Group of Schools learners in football jerseys and hats posing together on the sports field",
  },
  {
    src: funDay02,
    category: "School Photos" as const,
    title: "Jersey day crew",
    alt: "Learners in football jerseys laughing together outdoors at Able God Group of Schools",
  },
  {
    src: funDay03,
    category: "School Photos" as const,
    title: "Fun day moments",
    alt: "Able God Group of Schools learners chatting and laughing during the fun day",
  },
  {
    src: funDay04,
    category: "School Photos" as const,
    title: "Resting in the shade",
    alt: "Learners in red jerseys and hats sitting together under an umbrella at sports day",
  },
  {
    src: funDay05,
    category: "School Photos" as const,
    title: "Team spirit",
    alt: "Able God Group of Schools learners in red football jerseys enjoying sports day",
  },
  {
    src: funDay06,
    category: "School Photos" as const,
    title: "Friends at sports day",
    alt: "Learners and friends seated together outdoors during sports day",
  },
  {
    src: funDay07,
    category: "School Photos" as const,
    title: "Sun hats and good friends",
    alt: "Two Able God Group of Schools learners in sun hats posing on the school grounds",
  },
  {
    src: funDay08,
    category: "School Photos" as const,
    title: "Cheering together",
    alt: "A large group of learners in jerseys and hats gathered on the sports field",
  },
  {
    src: funDay09,
    category: "School Photos" as const,
    title: "Marking progress reports",
    alt: "Able God Group of Schools teachers marking progress report books in a classroom",
  },
  {
    src: funDay10,
    category: "School Photos" as const,
    title: "Staff at work on reports",
    alt: "Teachers working through progress report books at their desks",
  },
  {
    src: funDay11,
    category: "School Photos" as const,
    title: "Reports in progress",
    alt: "Able God Group of Schools staff marking progress reports together around a table",
  },
  {
    src: funDay12,
    category: "School Photos" as const,
    title: "Braai day on the grill",
    alt: "Staff grilling pork chops on an open braai beside the pink wall at Able God Group of Schools",
  },
  {
    src: funDay13,
    category: "School Photos" as const,
    title: "Tending the braai",
    alt: "A staff member in an Able God Group of Schools Best Wishes T-shirt turning meat on the grill while a colleague serves",
  },
  {
    src: funDay14,
    category: "School Photos" as const,
    title: "Meat on the braai",
    alt: "Staff in football jerseys placing fresh pork chops on a braai stand",
  },
  {
    src: funDay15,
    category: "School Photos" as const,
    title: "Braai in the afternoon sun",
    alt: "Staff in jerseys and hats gathered around the braai with salad ready",
  },
  {
    src: funDay16,
    category: "School Photos" as const,
    title: "Lunch is served",
    alt: "Staff in football jerseys sharing sadza, tomato and onion salad at a table outdoors",
  },
  {
    src: funDay17,
    category: "School Photos" as const,
    title: "Staff lunch together",
    alt: "Colleagues chatting over plates of sadza and salad beside the school building",
  },
  {
    src: funDay18,
    category: "School Photos" as const,
    title: "Checking the chops",
    alt: "Staff in red jerseys and caps looking over meat grilling on the braai",
  },
  {
    src: funDay19,
    category: "School Photos" as const,
    title: "Grill team",
    alt: "Staff in red jerseys and bucket hats grilling meat together",
  },
  {
    src: funDay20,
    category: "School Photos" as const,
    title: "Jersey day on campus",
    alt: "Two Able God Group of Schools learners in a pink jersey and tracksuit jacket along the classroom block",
  },
  {
    src: funDay21,
    category: "School Photos" as const,
    title: "Sharing the meal",
    alt: "Staff and learners gathered around a table of sadza, braaied meat and salad",
  },
  {
    src: funDay22,
    category: "School Photos" as const,
    title: "Enjoying the braai",
    alt: "Staff and learners eating braaied meat with sadza and fresh salad outdoors",
  },
  {
    src: funDay23,
    category: "School Photos" as const,
    title: "ECD graduation certificate",
    alt: "An Able God Junior ECD graduate in cap and gown holding a certificate of completion with family and the school director",
  },
  {
    src: funDay24,
    category: "School Photos" as const,
    title: "Graduate with certificate and gift",
    alt: "An Able God Junior ECD graduate holding a certificate of completion beside a wrapped graduation gift",
  },
  {
    src: funDay25,
    category: "School Photos" as const,
    title: "ECD graduation day",
    alt: "An Able God Junior ECD graduate with a certificate, gift and the school director in academic regalia",
  },
  {
    src: funDay26,
    category: "School Photos" as const,
    title: "Reciting at the ECD graduation",
    alt: "A young Able God Junior learner reciting into the microphone at the ECD graduation",
  },
  {
    src: funDay27,
    category: "School Photos" as const,
    title: "Speaking at the graduation",
    alt: "A young learner in a navy dress speaking into a microphone at the Able God Junior ECD graduation",
  },
  {
    src: funDay28,
    category: "School Photos" as const,
    title: "Barcelona jersey group",
    alt: "A group of learners in Barcelona jerseys posing on the school grounds with the crowd behind them",
  },
  {
    src: funDay29,
    category: "School Photos" as const,
    title: "Red jersey squad",
    alt: "Learners in red football jerseys posing together at the school sports event",
  },
  {
    src: funDay30,
    category: "School Photos" as const,
    title: "Watching from the steps",
    alt: "Learners and staff seated on the classroom steps watching the school sports day",
  },
  {
    src: funDay31,
    category: "School Photos" as const,
    title: "Jersey day pose",
    alt: "Three students in football jerseys posing in front of a brick wall",
  },
  {
    src: funDay32,
    category: "School Photos" as const,
    title: "Liverpool red group",
    alt: "Learners in red and white jerseys and hats lined up against a brick wall",
  },
  {
    src: funDay33,
    category: "School Photos" as const,
    title: "Pink jersey crew",
    alt: "A group of learners in matching pink jerseys smiling against a brick wall",
  },
  {
    src: funDay34,
    category: "School Photos" as const,
    title: "Six friends in jerseys",
    alt: "Six learners in colourful football jerseys and hats posing together",
  },
  {
    src: funDay35,
    category: "School Photos" as const,
    title: "Pink and proud",
    alt: "Learners in pink jerseys and sunglasses posing against a brick wall",
  },
  {
    src: funDay36,
    category: "School Photos" as const,
    title: "Five friends in pink",
    alt: "Five learners in pink and red jerseys smiling together",
  },
  {
    src: funDay37,
    category: "School Photos" as const,
    title: "Blue and pink jerseys",
    alt: "Five learners in blue, red and pink jerseys laughing together",
  },
  {
    src: funDay38,
    category: "School Photos" as const,
    title: "Light blue jerseys",
    alt: "Five learners in light blue, pink and red jerseys standing together",
  },
  {
    src: funDay39,
    category: "School Photos" as const,
    title: "A handshake on sports day",
    alt: "A learner in a red jersey shaking hands with a staff member in a Barcelona jersey",
  },
  {
    src: funDay40,
    category: "School Photos" as const,
    title: "Relaxing on the verandah",
    alt: "Staff and learners in jerseys sitting on the verandah chairs during the event",
  },
  {
    src: funDay41,
    category: "School Photos" as const,
    title: "Seated in the sun",
    alt: "Learners and staff in football jerseys relaxing outside the classroom block",
  },
  {
    src: funDay42,
    category: "School Photos" as const,
    title: "Friends on the verandah",
    alt: "Four friends in jerseys sharing a laugh while seated outside the classroom",
  },
  {
    src: funDay43,
    category: "School Photos" as const,
    title: "Snack time on sports day",
    alt: "Learners in jerseys holding snack boxes and drinks on the school grounds",
  },
  {
    src: funDay44,
    category: "School Photos" as const,
    title: "Treats for everyone",
    alt: "Crowd of learners in jerseys and caps enjoying snack boxes outside the classroom block",
  },
  {
    src: funDay45,
    category: "School Photos" as const,
    title: "Real Madrid white and pink",
    alt: "Large group of learners in white and pink jerseys posing together on the school grounds",
  },
  {
    src: funDay46,
    category: "School Photos" as const,
    title: "Together at the sports day",
    alt: "Learners in white and pink jerseys smiling together in front of the school buildings",
  },
  {
    src: funDay47,
    category: "School Photos" as const,
    title: "Two friends in Barcelona jerseys",
    alt: "Two learners in Barcelona jerseys posing with the crowd behind them",
  },
  {
    src: funDay48,
    category: "School Photos" as const,
    title: "Barcelona fans",
    alt: "Group of learners in Barcelona jerseys posing at the school event",
  },
  {
    src: funDay49,
    category: "School Photos" as const,
    title: "Arsenal red squad",
    alt: "Group of learners in red Arsenal jerseys posing together outdoors",
  },
  {
    src: funDay50,
    category: "School Photos" as const,
    title: "Staff on the verandah",
    alt: "Four staff members in football jerseys seated outside the classroom block",
  },
  {
    src: funDay51,
    category: "School Photos" as const,
    title: "Staff relaxing together",
    alt: "Four staff members in jerseys sitting together in front of a brick wall",
  },
  {
    src: funDay52,
    category: "School Photos" as const,
    title: "Examination in progress",
    alt: "Staff in jerseys smiling outside a classroom with an Able God Group of Schools examination-in-progress sign",
  },
  {
    src: funDay53,
    category: "School Photos" as const,
    title: "Laughing at the classroom door",
    alt: "A staff member in a red jersey laughing while learners look out of the classroom door",
  },
  {
    src: funDay54,
    category: "School Photos" as const,
    title: "Three colleagues",
    alt: "Three staff members in jerseys seated outside the classroom block",
  },
  {
    src: funDay55,
    category: "School Photos" as const,
    title: "Prize-giving with the principal",
    alt: "Four learners in school tracksuits and hats with the principal in graduation regalia, holding envelopes",
  },
  {
    src: funDay56,
    category: "School Photos" as const,
    title: "Principal congratulating a teacher",
    alt: "The principal in graduation regalia shaking hands with a teacher in a school hat",
  },
  {
    src: funDay57,
    category: "School Photos" as const,
    title: "Prize-giving group photo",
    alt: "Learners in school uniform holding certificates beside the principal",
  },
  {
    src: funDay58,
    category: "School Photos" as const,
    title: "Prize-giving with a teacher",
    alt: "Learners and a teacher standing beside the principal after the prize-giving",
  },
  {
    src: funDay59,
    category: "School Photos" as const,
    title: "Learners with the principal",
    alt: "Six learners in uniform with the principal after receiving their awards",
  },
  {
    src: funDay60,
    category: "School Photos" as const,
    title: "Prize-giving class group",
    alt: "Learners in pink shirts and tracksuits standing with the principal in graduation regalia",
  },
  {
    src: funDay61,
    category: "School Photos" as const,
    title: "Best improving and overall best awards",
    alt: "A learner and a teacher with the principal holding two certificates of achievement",
  },
  {
    src: funDay62,
    category: "School Photos" as const,
    title: "Certificates of achievement",
    alt: "Learners holding certificates of achievement beside the principal",
  },
  {
    src: funDay63,
    category: "School Photos" as const,
    title: "Overall best and best achiever awards",
    alt: "A learner and a teacher with the principal holding two certificates",
  },
  {
    src: funDay64,
    category: "School Photos" as const,
    title: "Best achiever certificate",
    alt: "A learner receiving a best achiever certificate from the principal with a teacher",
  },
  {
    src: funDay65,
    category: "School Photos" as const,
    title: "Best achiever award",
    alt: "A learner holding a best achiever certificate between a teacher and the principal",
  },
  {
    src: funDay66,
    category: "School Photos" as const,
    title: "Sports award presentation",
    alt: "A learner holding a sports award certificate between a teacher and the principal",
  },
  {
    src: funDay67,
    category: "School Photos" as const,
    title: "Best achiever handshake",
    alt: "A learner shaking hands with a teacher while the principal holds a best achiever certificate",
  },
  {
    src: funDay68,
    category: "School Photos" as const,
    title: "Overall best award, Sciences",
    alt: "A learner with a teacher and the principal holding two certificates of achievement",
  },
].map((item, index) => ({ ...item, id: index + 1 }));

const Gallery = () => {
  const [activeCategory, setActiveCategory] = useState("All");
  const [selectedImage, setSelectedImage] = useState<number | null>(null);
  const { data: uploadedItems = [] } = useQuery({
    queryKey: ["public-gallery"],
    queryFn: async () => getRows(await api.get<PublishedGalleryItem[] | { results?: PublishedGalleryItem[] }>("/content/gallery/", {
      show_on_homepage: "false",
      item_type: "image",
    })),
    retry: false,
    staleTime: 60_000,
  });

  const visibleItems: GalleryItem[] = [
    ...uploadedItems.map((item) => {
      const isPrimary = item.category === PRIMARY_GALLERY || /primary|junior|ecd/i.test(item.category);
      const isPoster = !isPrimary && (item.category === "School Posters & Designs" || /poster|flyer|design/i.test(`${item.category} ${item.title}`));
      return {
        id: -item.id,
        src: item.image_url,
        category: isPrimary ? PRIMARY_GALLERY : isPoster ? "School Posters & Designs" as const : "School Photos" as const,
        title: item.title,
        alt: item.description || item.title,
        isPoster,
      };
    }),
    ...galleryItems,
  ];

  const filteredItems = activeCategory === "All"
    ? visibleItems
    : visibleItems.filter(item => item.category === activeCategory);
  const pos = filteredItems.findIndex(i => i.id === selectedImage);
  const selectedItem = visibleItems.find((item) => item.id === selectedImage);
  const step = (d: number) => {
    if (pos < 0) return;
    setSelectedImage(filteredItems[(pos + d + filteredItems.length) % filteredItems.length].id);
  };
  useEffect(() => {
    if (selectedImage === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedImage(null);
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <Layout>
      {/* Collegiate Hero Banner */}
      <section className="relative min-h-[460px] w-full flex items-center justify-center overflow-hidden bg-[#10264f]">
        <div className="absolute inset-0">
          <img
            src={schoolAssembly}
            alt="Able God Group of Schools gallery gathering"
            className="w-full h-full object-cover object-center"
            style={{ objectPosition: "center 30%" }}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#10264f]/92 via-[#10264f]/85 to-[#10264f]/95" />
        </div>

        <div className="container relative z-10 mx-auto px-4 py-16 text-center">
          <div className="max-w-3xl mx-auto space-y-6">
            <span className="inline-flex items-center gap-2 bg-accent/90 text-accent-foreground text-xs font-bold tracking-widest uppercase px-5 py-2 rounded-full shadow-lg">
              Campus Life &amp; Celebrations
            </span>

            <h1 className="font-heading text-4xl sm:text-5xl md:text-6xl font-bold text-white leading-tight tracking-tight">
              Campus &amp; Community <span className="italic font-serif text-accent">Gallery</span>
            </h1>

            <div className="w-16 h-1 bg-accent mx-auto rounded-full" />

            <p className="text-white/85 text-lg md:text-xl font-light leading-relaxed max-w-2xl mx-auto">
              Visual glimpses into the vibrant student life, academic achievements, morning assemblies, and faith
              moments at Able God Group of Schools.
            </p>
          </div>
        </div>
      </section>

      {/* Category Filter */}
      <section className="py-8 bg-card border-b border-border sticky top-20 z-40">
        <div className="container mx-auto px-4">
          <div className="flex flex-wrap justify-center gap-3">
            {categories.map((category) => (
              <button
                key={category}
                onClick={() => setActiveCategory(category)}
                className={`px-5 py-2 rounded-full text-sm font-medium transition-all ${
                  activeCategory === category
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
                }`}
              >
                {category}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Gallery Grid */}
      <section className="py-12 bg-background">
        <div className="container mx-auto px-4">
          {activeCategory === PRIMARY_GALLERY && (
            <div className="mb-8 rounded-2xl border border-[#10264f]/10 bg-white p-5 text-center">
              <h2 className="font-serif text-2xl font-bold text-[#10264f]">Primary School Gallery</h2>
              <p className="mx-auto mt-1 max-w-xl text-sm text-muted-foreground">Life in ECD and Grades 1 to 7 at Able God Group of Schools.{filteredItems.length === 0 ? " Photos will appear here as soon as the school uploads them." : ""}</p>
              <Link to="/primary" className="mt-3 inline-block text-sm font-bold text-[#c51f67] hover:underline">About our Primary School</Link>
            </div>
          )}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {filteredItems.map((item, index) => (
              <button
                type="button"
                key={item.id}
                onClick={() => setSelectedImage(item.id)}
                aria-label={`Open image: ${item.title}`}
                className={`group relative w-full ${item.isPoster ? "aspect-[4/5]" : "aspect-square"} overflow-hidden rounded-xl bg-secondary text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2`}
                style={{ animationDelay: `${index * 50}ms` }}
              >
                <img src={item.src} alt={item.alt} loading="lazy" className={`absolute inset-0 h-full w-full ${item.isPoster ? "bg-white object-contain" : "object-cover transition-transform duration-700 group-hover:scale-110"}`} />
                
                {/* Overlay */}
                <div className="absolute inset-0 bg-gradient-to-t from-forest-dark/90 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100">
                  <div className="absolute bottom-0 left-0 right-0 p-4">
                    <span className="text-xs text-accent font-medium">{item.category}</span>
                    <h3 className="text-primary-foreground font-semibold">{item.title}</h3>
                  </div>
                </div>

              </button>
            ))}
          </div>

          {filteredItems.length === 0 && (
            <div className="text-center py-20">
              <Image className="h-16 w-16 text-muted-foreground/30 mx-auto mb-4" />
              <p className="text-muted-foreground">No images found in this category.</p>
            </div>
          )}
        </div>
      </section>

      {/* Lightbox Modal */}
      {selectedImage && (
        <div 
          className="fixed inset-0 z-50 bg-forest-dark/95 flex items-center justify-center p-4"
          onClick={() => setSelectedImage(null)}
        >
          <button 
            className="absolute top-6 right-6 h-12 w-12 rounded-full bg-card/10 flex items-center justify-center hover:bg-card/20 transition-colors"
            onClick={() => setSelectedImage(null)}
          >
            <X className="h-6 w-6 text-primary-foreground" />
          </button>
          
          <button aria-label="Previous" onClick={(e) => { e.stopPropagation(); step(-1); }} className="absolute left-4 md:left-8 h-12 w-12 rounded-full bg-card/10 flex items-center justify-center hover:bg-card/20">
            <ChevronLeft className="h-7 w-7 text-primary-foreground" />
          </button>
          <figure className="max-w-5xl w-full animate-scale-in" onClick={(e) => e.stopPropagation()}>
            {selectedItem && <img src={selectedItem.src} alt={selectedItem.alt} className="max-h-[80vh] w-full rounded-xl object-contain" />}
            <figcaption className="mt-4 text-center text-primary-foreground">
              {selectedItem?.title}
              <span className="ml-3 text-sm text-primary-foreground/60">{pos + 1} / {filteredItems.length}</span>
            </figcaption>
          </figure>
          <button aria-label="Next" onClick={(e) => { e.stopPropagation(); step(1); }} className="absolute right-4 md:right-8 h-12 w-12 rounded-full bg-card/10 flex items-center justify-center hover:bg-card/20">
            <ChevronRight className="h-7 w-7 text-primary-foreground" />
          </button>
        </div>
      )}

    </Layout>
  );
};

export default Gallery;
