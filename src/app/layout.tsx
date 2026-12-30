import type { Metadata } from "next"
import "./globals.css"
import Script from 'next/script'


export const metadata: Metadata = {
  title: "CYIENT Connect | CyAILS",
  description: "Training operations, attendance and school support.",
  icons: { icon: "/cyails-icon-192.png", apple: "/cyails-icon-192.png" },
  openGraph: {
    title: "CYIENT Connect | CyAILS",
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
        <meta name="theme-color" content="#087b7a" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="CYIENT Connect" />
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
