import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import Header from "@/app/_components/Header";
import Hero from "@/app/_components/Hero";
import CvBuilderSpotlight from "@/app/_components/CvBuilderSpotlight";
import FeatureSpotlights from "@/app/_components/FeatureSpotlights";
import YoutubeCarousel from "@/app/_components/YoutubeCarousel";
import YoutubeCarouselSkeleton from "@/app/_components/YoutubeCarouselSkeleton";
import CoursePreview from "@/app/_components/CoursePreview";
import Features from "@/app/_components/Features";
import Footer from "@/app/_components/Footer";

export const metadata: Metadata = {
  title: "LynxDEV",
  description:
    "Free developer community — learn web development with interactive courses and roadmaps, prep for interviews, solve DSA problems, build an ATS-safe CV, and get AI mentorship.",
};

export default async function Home() {
  const { userId } = await auth();
  if (userId) redirect("/dashboard");

  return (
    <div className="flex flex-col min-h-screen">
      <Header />
      <main>
        <Hero />
        <CvBuilderSpotlight />
        <FeatureSpotlights />
        <Suspense fallback={<YoutubeCarouselSkeleton />}>
          <YoutubeCarousel />
        </Suspense>
        <CoursePreview />
        <Features />
      </main>
      <Footer />
    </div>
  );
}
