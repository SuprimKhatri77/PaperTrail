import { LandingNav } from "@/components/landing/landing-nav";
import { getNavCatalog } from "@/lib/catalog/queries";

/**
 * The top navigation for the landing and every public page. Its menus show
 * the first few universities (with their first few programs) and classes,
 * plus links to the full lists, so the nav stays small however big the
 * catalog gets.
 */
export async function SiteNav() {
  const { universities, classes, totals } = await getNavCatalog();
  return <LandingNav universities={universities} classes={classes} totals={totals} />;
}
