import "./globals.css";

export const metadata = {
  title: {
    default: "Gold, Silver & Platinum Rates Today",
    template: "%s | Metal Rates",
  },
  description:
    "Live gold, silver and platinum rates in INR with a metal price and GST calculator.",
  keywords: [
    "gold price today",
    "silver price today",
    "platinum rate",
    "metal rates in India",
    "gold rate calculator",
    "silver rate calculator",
  ],
  applicationName: "Metal Rates",
  category: "finance",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    title: "Gold, Silver & Platinum Rates Today",
    description:
      "Check live metal rates in INR and calculate prices with making charges and GST.",
    type: "website",
    locale: "en_IN",
    siteName: "Metal Rates",
  },
  twitter: {
    card: "summary",
    title: "Gold, Silver & Platinum Rates Today",
    description:
      "Check live metal rates in INR and calculate prices with making charges and GST.",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0a1214",
};

const structuredData = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Metal Rates",
  applicationCategory: "FinanceApplication",
  operatingSystem: "Web",
  description:
    "Live gold, silver and platinum rates in INR with a metal price, making charge and GST calculator.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
