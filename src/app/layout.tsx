import type { Metadata } from "next"
import "./globals.css"
import Script from 'next/script'


export const metadata: Metadata = {
  title: "CYIENT AI LABS | Training Management",
  description: "Training operations, attendance and school support.",
  openGraph: {
    title: "CYIENT AI LABS | Training Management",
    description: "Training operations, attendance and school support.",
  },
}

export default function RootLayout({
  children,
}: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#235a9f" />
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
        {children}
      </body>
    </html>
  )
}
