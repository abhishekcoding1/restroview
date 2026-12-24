import type { Metadata } from "next";
import "@/styles/globals.css";
export const metadata: Metadata = { title:"RestroView — QR Ordering for Restaurants", description:"Manage QR menus, table orders, staff, billing and visit rewards in one restaurant workspace." };
export const viewport = { width: "device-width", initialScale: 1, themeColor: "#18364a" };
export default function RootLayout({children}:{children:React.ReactNode}){ return <html lang="en"><head><link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png"/><link rel="icon" href="/favicon-64.png" sizes="64x64" type="image/png"/><link rel="apple-touch-icon" href="/apple-touch-icon.png"/><link rel="preload" as="image" href="/logo-icon.png"/></head><body>{children}</body></html> }
