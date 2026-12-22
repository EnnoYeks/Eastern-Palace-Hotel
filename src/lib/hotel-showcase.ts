export type ShowcaseCard = {
  id: string;
  image: string;
  imageAlt: string;
  meta: string;
  title: string;
  description: string;
  href: string;
  actionLabel: string;
};

export const heroImage = {
  src: "/images/hotel-hero.jpg",
  alt: "Illustrative exterior concept of a timber and stone hillside hotel in the East African highlands at golden hour",
};

export const roomCards: ShowcaseCard[] = [
  {
    id: "deluxe-suite",
    image: "/images/suite-deluxe.jpg",
    imageAlt: "Illustrative deluxe king suite overlooking green highland hills",
    meta: "King bed · Highland view",
    title: "Deluxe Highland Suite",
    description:
      "Calm natural tones, soft evening lighting, and wide windows oriented toward the surrounding hills.",
    href: "/accommodation",
    actionLabel: "Request stay",
  },
  {
    id: "executive-suite",
    image: "/images/suite-executive.jpg",
    imageAlt: "Illustrative executive suite with oak work desk and timber screen",
    meta: "Living area · Work desk",
    title: "Executive Corner Suite",
    description:
      "Extra room to unwind or work quietly, separated by warm timber screening and tailored seating.",
    href: "/accommodation",
    actionLabel: "Request stay",
  },
];

export const experienceCards: ShowcaseCard[] = [
  {
    id: "restaurant",
    image: "/images/restaurant-dining.jpg",
    imageAlt: "Illustrative modern hotel restaurant interior with warm pendant lighting",
    meta: "All-day dining · Evening service",
    title: "The Restaurant",
    description:
      "Warm oak tables, soft pendant lighting, and a calm dining room prepared for confirmed menus and service hours.",
    href: "/restaurant",
    actionLabel: "Explore dining",
  },
  {
    id: "facilities",
    image: "/images/facilities-lounge.jpg",
    imageAlt: "Illustrative garden terrace and evening guest lounge with fire bowl",
    meta: "Outdoor terrace · Guest lounge",
    title: "Courtyard & Lounge",
    description:
      "A garden terrace and lounge designed for slow evenings after travel or a day exploring Bududa.",
    href: "/facilities",
    actionLabel: "View facilities",
  },
  {
    id: "events",
    image: "/images/events-hall.jpg",
    imageAlt: "Illustrative sunlit meeting and event pavilion with slatted wood ceiling",
    meta: "Boardroom · Private functions",
    title: "Meetings & Events",
    description:
      "Daylit gathering spaces opening toward the garden for executive meetings, retreats, and private occasions.",
    href: "/events",
    actionLabel: "Explore events",
  },
];

export const galleryCards = [
  {
    id: "exterior",
    image: "/images/hotel-hero.jpg",
    alt: "Illustrative exterior view of a stone and timber hillside hotel at golden hour",
    title: "Highland Arrival",
    meta: "Exterior concept · Golden hour",
  },
  {
    id: "deluxe",
    image: "/images/suite-deluxe.jpg",
    alt: "Illustrative deluxe king bedroom with warm timber headboard and hill view",
    title: "Deluxe Highland Suite",
    meta: "Rooms · Illustrative preview",
  },
  {
    id: "executive",
    image: "/images/suite-executive.jpg",
    alt: "Illustrative executive suite featuring sitting lounge and oak desk",
    title: "Executive Corner Suite",
    meta: "Suites · Illustrative preview",
  },
  {
    id: "dining",
    image: "/images/restaurant-dining.jpg",
    alt: "Illustrative evening restaurant dining room with oak tables",
    title: "The Restaurant",
    meta: "Dining · Twilight atmosphere",
  },
  {
    id: "terrace",
    image: "/images/facilities-lounge.jpg",
    alt: "Illustrative outdoor courtyard terrace and guest lounge at dusk",
    title: "Courtyard & Lounge",
    meta: "Grounds · Evening terrace",
  },
  {
    id: "pavilion",
    image: "/images/events-hall.jpg",
    alt: "Illustrative meeting and conference pavilion with garden doors",
    title: "Event Pavilion",
    meta: "Meetings · Garden daylight",
  },
];
