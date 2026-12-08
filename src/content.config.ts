import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

const blog = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "./src/content/blog" }),
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
    pubDate: z.coerce.date(),
  }),
});

const work = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "./src/content/work" }),
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
    pubDate: z.coerce.date(),
    image: z.string().optional(),
    tags: z.array(z.string()).default([]),
    // The live site.
    url: z.string().url().optional(),
    // Position in the homepage list, lowest first; entries without one go last.
    order: z.number().optional(),
    // Client work under NDA: the homepage shows a placeholder in place of a screenshot.
    nda: z.boolean().default(false),
  }),
});

export const collections = { blog, work };
