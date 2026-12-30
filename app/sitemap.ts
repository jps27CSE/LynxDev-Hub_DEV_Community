import type { MetadataRoute } from "next";
import { getAllCourses } from "@/lib/course-data";
import { getAllCategories } from "@/lib/interview-data";
import { TOP_PROBLEMS } from "@/config/problems/top-problems";
import { getSortedPosts } from "@/config/blog";
import { getAllModuleSlugs, getModule } from "@/config/system-design/registry";
import {
  getAllModuleSlugs as getAllDsaModuleSlugs,
  getModule as getDsaModule,
} from "@/config/dsa/registry";

const BASE_URL = "https://lynxdev.io";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPages: MetadataRoute.Sitemap = [
    {
      url: BASE_URL,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${BASE_URL}/dashboard`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/courses`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/interview`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/problems`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/system-design`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/dsa`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/mentor`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/feedback`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${BASE_URL}/whats-new`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${BASE_URL}/blog`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.8,
    },
  ];

  // Blog posts are public and indexable, so each one belongs in the sitemap.
  // `lastModified` is the post's own date rather than `new Date()` — a page that
  // has not been edited should not tell crawlers it changed today.
  const blogPages: MetadataRoute.Sitemap = getSortedPosts().map((post) => ({
    url: `${BASE_URL}/blog/${post.slug}`,
    lastModified: new Date(post.date),
    changeFrequency: "monthly" as const,
    priority: 0.7,
  }));

  // Course reads intentionally throw so pages can render their error boundary.
  // The sitemap must still generate during a build-time DB outage, so omit
  // DB-backed entries rather than failing the whole route.
  const [coursesResult, categoriesResult] = await Promise.allSettled([
    getAllCourses(),
    getAllCategories(),
  ]);
  const courses =
    coursesResult.status === "fulfilled" ? coursesResult.value : [];
  const categories =
    categoriesResult.status === "fulfilled" ? categoriesResult.value : [];

  const coursePages: MetadataRoute.Sitemap = courses.map((c) => ({
    url: `${BASE_URL}/courses/${c.id}`,
    lastModified: new Date(),
    changeFrequency: "weekly" as const,
    priority: 0.8,
  }));

  const categoryPages: MetadataRoute.Sitemap = categories.map((c) => ({
    url: `${BASE_URL}/interview/${c.slug}`,
    lastModified: new Date(),
    changeFrequency: "weekly" as const,
    priority: 0.8,
  }));

  const problemPages: MetadataRoute.Sitemap = TOP_PROBLEMS.map((p) => ({
    url: `${BASE_URL}/problems/${p.slug}`,
    lastModified: new Date(),
    changeFrequency: "monthly" as const,
    priority: 0.7,
  }));

  const systemDesignPages: MetadataRoute.Sitemap = [];
  try {
    const slugs = getAllModuleSlugs();
    for (const slug of slugs) {
      const mod = await getModule(slug);
      if (!mod) continue;
      systemDesignPages.push({
        url: `${BASE_URL}/system-design/${slug}`,
        lastModified: new Date(),
        changeFrequency: "weekly" as const,
        priority: 0.7,
      });
      if (mod.task) {
        systemDesignPages.push({
          url: `${BASE_URL}/system-design/${slug}/task`,
          lastModified: new Date(),
          changeFrequency: "weekly" as const,
          priority: 0.7,
        });
      }
      for (const lesson of mod.lessons) {
        systemDesignPages.push({
          url: `${BASE_URL}/system-design/${slug}/lesson/${lesson.slug}`,
          lastModified: new Date(),
          changeFrequency: "monthly" as const,
          priority: 0.6,
        });
      }
    }
  } catch {
    // ignore if not built yet
  }

  const dsaPages: MetadataRoute.Sitemap = [];
  try {
    const dsaSlugs = getAllDsaModuleSlugs();
    for (const slug of dsaSlugs) {
      const mod = getDsaModule(slug);
      if (!mod) continue;
      dsaPages.push({
        url: `${BASE_URL}/dsa/${slug}`,
        lastModified: new Date(),
        changeFrequency: "weekly" as const,
        priority: 0.7,
      });
      if (mod.kind === "lesson+task") {
        dsaPages.push({
          url: `${BASE_URL}/dsa/${slug}/task`,
          lastModified: new Date(),
          changeFrequency: "weekly" as const,
          priority: 0.7,
        });
      }
      for (const lesson of mod.lessons) {
        dsaPages.push({
          url: `${BASE_URL}/dsa/${slug}/lesson/${lesson.slug}`,
          lastModified: new Date(),
          changeFrequency: "monthly" as const,
          priority: 0.6,
        });
      }
    }
  } catch {
    // ignore if not built yet
  }

  return [
    ...staticPages,
    ...coursePages,
    ...categoryPages,
    ...problemPages,
    ...blogPages,
    ...systemDesignPages,
    ...dsaPages,
  ];
}
