import type { Metadata, Viewport } from "next";
import { Toaster } from "@/components/toaster";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "MedStore", template: "%s · MedStore" },
  description: "Billing, stock and online orders for Indian medical stores",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#003032" };

const themeInit = `(function(){try{var h=window.location.hostname;var isStaff=h.startsWith('app.')||h.startsWith('admin.')||h==='localhost'||h==='127.0.0.1';if(!isStaff){document.documentElement.classList.remove('dark');return;}var t=localStorage.getItem('medstore-theme');if(t==='dark'){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400&display=swap"
          rel="stylesheet"
        />
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
