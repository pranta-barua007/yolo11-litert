import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { Header } from "@/components/header";
import { Providers } from "@/components/providers";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

const THEME_INIT_SCRIPT = `(function(){try{var k="yolo-litert-theme";var t=localStorage.getItem(k);var d=t==="dark"||(t!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);document.documentElement.style.colorScheme=d?"dark":"light";}catch(e){}})();`;

export const metadata: Metadata = {
  metadataBase: new URL("https://pranta-barua007.github.io/yolo11-litert/"),
  applicationName: "YOLO11 LiteRT",
  title: {
    default: "YOLO11 LiteRT | Browser Vision Workbench",
    template: "%s | YOLO11 LiteRT",
  },
  description:
    "Real-time YOLO11 object detection, instance segmentation, and pose estimation running locally in your browser with Google LiteRT on WebGPU and WASM.",
  keywords: [
    "YOLO11",
    "LiteRT",
    "TFLite",
    "WebGPU",
    "WebAssembly",
    "object detection",
    "instance segmentation",
    "pose estimation",
    "FormCheck",
  ],
  authors: [{ name: "Pranta Barua", url: "https://github.com/pranta-barua007" }],
  openGraph: {
    type: "website",
    siteName: "YOLO11 LiteRT",
    title: "YOLO11 LiteRT | Browser Vision Workbench",
    description:
      "Real-time YOLO11 detection, segmentation, and 17-keypoint pose estimation running locally in your browser via WebGPU and WASM.",
  },
  twitter: {
    card: "summary",
    title: "YOLO11 LiteRT | Browser Vision Workbench",
    description:
      "Real-time YOLO11 detection, segmentation, and 17-keypoint pose estimation running locally in your browser via WebGPU and WASM.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#1c1917" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn(
        "h-full antialiased font-sans",
        inter.variable,
        geistMono.variable
      )}
    >
      <head>
        <script>{THEME_INIT_SCRIPT}</script>
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <Providers>
          <Header />
          <main id="main-content" className="flex flex-1 flex-col">
            {children}
          </main>
        </Providers>
      </body>
    </html>
  );
}
