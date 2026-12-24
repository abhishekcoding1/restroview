import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title:"RestroView — QR Ordering for Restaurants", description:"Manage QR menus, table orders, staff, billing and visit rewards in one restaurant workspace." };
export const viewport = { width: "device-width", initialScale: 1, themeColor: "#18364a" };
export default function RootLayout({children}:{children:React.ReactNode}){ return <html lang="en"><head><link rel="icon" href="/favicon.svg" type="image/svg+xml"/></head><body>{children}</body></html> }
