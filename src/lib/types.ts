export interface LinkItem {
  label: string;
  url: string;
  icon: 'linkedin' | 'github' | 'mail' | string;
}

export interface Experience {
  role: string;
  clientRole?: string;
  company: string;
  location: string;
  start: string; // YYYY-MM
  end: string | null; // YYYY-MM or null = present
  highlights: string[];
  tags: string[];
  placeholder?: boolean;
}

export interface Skill {
  name: string;
  level: number; // 1..5
  note: string;
}

export interface SkillGroup {
  id: string;
  label: string;
  skills: Skill[];
}

export interface Project {
  id: string;
  title: string;
  summary: string;
  problem: string;
  approach: string;
  architecture: { nodes: string[]; caption: string };
  stack: string[];
  outcome: string;
  metrics: { value: string; label: string }[];
  placeholder?: boolean;
}

export interface Certification {
  name: string;
  issuer: string;
  date: string;
  expires: string;
  url: string;
  placeholder?: boolean;
}

export interface Content {
  site: {
    url: string;
    lang: string;
    title: string;
    description: string;
    ogImage: string;
    ogImageAlt: string;
    twitterHandle: string;
    themeColor: string;
  };
  person: {
    name: string;
    shortName: string;
    title: string;
    tagline: string;
    location: string;
    email: string;
    phone: string;
    resume: string;
    resumeFileName: string;
    links: LinkItem[];
    currentRole: { title: string; clientRole: string; company: string; since: string };
  };
  nav: { id: string; label: string }[];
  about: { heading: string; paragraphs: string[]; stats: { value: string; label: string }[] };
  experience: Experience[];
  skills: { intro: string; groups: SkillGroup[] };
  projects: Project[];
  certifications: Certification[];
  achievements: string[];
  education: { degree: string; school: string; years: string }[];
  contact: {
    heading: string;
    text: string;
    form: { provider: 'web3forms' | 'formspree' | string; endpoint: string; accessKey: string };
  };
  footer: { text: string };
}
