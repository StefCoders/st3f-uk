import lrradioLogo from "../assets/lrradio.webp";
import moinestifmLogo from "../assets/moinestifm.webp";

export const email = "hi@st3f.uk";
export const discord = "@st3fwz";
export const github = "https://github.com/stefcoders";
export const statusUrl = "https://status.st3f.uk";

export const navLinks = [
  { key: "radio", label: "Radio", href: "/#radio" },
  { key: "projects", label: "Projects", href: "/#projects" },
  { key: "servers", label: "Servers", href: "/#servers" },
  { key: "contact", label: "Contact", href: "/#contact" },
  { key: "about", label: "About", href: "/about/" },
];

export const stations = [
  {
    name: "London Romanian Radio",
    description: "Romanian radio in the UK",
    logo: lrradioLogo.src,
    // The logo is dark navy, so it needs a light tile.
    tileClass: "bg-[#eef3fb]",
    url: "https://lrradio.uk",
    domain: "lrradio.uk",
    azuraSlug: "lrr",
    streamUrl: "https://play.lrradio.uk",
  },
  {
    name: "Moinești FM",
    description: "Local radio from Moinești, Romania",
    logo: moinestifmLogo.src,
    tileClass: "bg-[#17243b]",
    url: "https://moinestifm.ro",
    domain: "moinestifm.ro",
    azuraSlug: "moinesti_fm",
    streamUrl: "https://listen.moinestifm.ro/radio.mp3",
  },
];

export const projects = [
  {
    name: "RODAB",
    description: "Romanian Digital Audio Broadcasting",
    url: "https://rodab.ro",
    domain: "rodab.ro",
    state: "Building",
  },
  {
    name: "Nexus",
    description: "Ultra-cheap radio hosting",
    url: "https://nexusaudio.eu",
    domain: "nexusaudio.eu",
    state: "Live",
  },
];

export const servers = [
  { name: "London", host: "ldn.st3f.uk" },
  { name: "France", host: "fra.st3f.uk" },
];
