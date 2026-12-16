import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"
import "./globals.css"
import Script from 'next/script'
import OnlineSync from '@/components/OnlineSync'

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] })
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] })

export const metadata: Metadata = {
  title: "CYIENT AI LABS - STEM ROBO Training Management",
  description: "Robotics training management across 50 schools",
  openGraph: {
    title: "CYIENT AI LABS - STEM ROBO Training Management",
    description: "Robotics training management across 50 schools",
  },
}

export default function RootLayout({
  children,
}: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#4f46e5" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="CYIENT AI LABS" />
      </head>
      <body className="min-h-full flex flex-col">
        <Script id="sw-register" strategy="afterInteractive">
          {`
            if ('serviceWorker' in navigator) {
              navigator.serviceWorker.register('/sw.js').then((reg) => {
                console.log('SW registered', reg)
              }).catch((err) => {
                console.log('SW error', err)
              })
            }
          `}
        </Script>
        <OnlineSync />
        {children}
      </body>
    </html>
  )
}
