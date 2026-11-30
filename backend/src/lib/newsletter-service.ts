import { prisma } from "./prisma.js";
import { sendEmail } from "./mailer.js";

function getBaseFrontendUrl(): string {
  return (process.env.FRONTEND_ORIGIN || process.env.CUSTOMER_ACCOUNT_BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
}

function getBackendApiUrl(): string {
  const port = process.env.PORT || 4000;
  return (process.env.API_BASE_URL || `http://localhost:${port}`).replace(/\/+$/, "");
}

export async function sendEquipmentDigestEmail({
  businessId,
  email,
  isWelcome = true,
}: {
  businessId: string;
  email: string;
  isWelcome?: boolean;
}) {
  const storeUrl = getBaseFrontendUrl();
  const apiUrl = getBackendApiUrl();

  // 1. Fetch live products for digest: New Arrivals and Trending Equipment
  const [newArrivals, trending] = await Promise.all([
    prisma.product.findMany({
      where: { businessId, state: "ACTIVE", isPublished: true },
      orderBy: { createdAt: "desc" },
      take: 3,
      select: {
        id: true,
        name: true,
        sku: true,
        sellingPrice: true,
        category: true,
        imageUrl: true,
        productImages: {
          where: { mediaAsset: { status: "ACTIVE", secureUrl: { not: null } } },
          orderBy: [{ isPrimary: "desc" }, { position: "asc" }],
          take: 1,
          select: { mediaAsset: { select: { secureUrl: true } } },
        },
      },
    }),
    prisma.product.findMany({
      where: {
        businessId,
        state: "ACTIVE",
        isPublished: true,
      },
      orderBy: [{ updatedAt: "desc" }],
      take: 3,
      select: {
        id: true,
        name: true,
        sku: true,
        sellingPrice: true,
        category: true,
        imageUrl: true,
        productImages: {
          where: { mediaAsset: { status: "ACTIVE", secureUrl: { not: null } } },
          orderBy: [{ isPrimary: "desc" }, { position: "asc" }],
          take: 1,
          select: { mediaAsset: { select: { secureUrl: true } } },
        },
      },
    }),
  ]);

  const mapProductCard = (p: typeof newArrivals[0], tag: string) => {
    const imgUrl = p.productImages[0]?.mediaAsset?.secureUrl || p.imageUrl || `${storeUrl}/oceantoolslogo.png`;
    const priceFormatted = `₦${Number(p.sellingPrice).toLocaleString("en-NG", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
    const productLink = `${storeUrl}/product/${encodeURIComponent(p.sku)}`;

    return `
      <div style="background-color: #ffffff; border: 1px solid #fed7aa; border-radius: 16px; padding: 16px; margin-bottom: 16px; display: flex; align-items: center; gap: 16px;">
        <img src="${imgUrl}" alt="${p.name}" style="width: 80px; height: 80px; object-fit: contain; border-radius: 10px; background-color: #fff7ed; padding: 4px; border: 1px solid #ffedd5; flex-shrink: 0;" />
        <div style="flex: 1; min-width: 0;">
          <span style="display: inline-block; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: #ea580c; background-color: #ffedd5; padding: 2px 8px; border-radius: 6px; margin-bottom: 4px;">
            ${tag}
          </span>
          <h4 style="margin: 2px 0 4px 0; font-size: 14px; font-weight: 700; color: #1c1917; text-overflow: ellipsis; overflow: hidden; white-space: nowrap;">
            ${p.name}
          </h4>
          <p style="margin: 0 0 8px 0; font-size: 11px; color: #78716c; font-family: monospace;">SKU: ${p.sku} • ${p.category || "General Equipment"}</p>
          <div style="display: flex; align-items: center; justify-content: space-between;">
            <span style="font-size: 15px; font-weight: 800; color: #1c1917;">${priceFormatted}</span>
            <a href="${productLink}" style="display: inline-block; background-color: #1c1917; color: #ffffff; text-decoration: none; font-size: 11px; font-weight: 700; padding: 6px 14px; border-radius: 8px;">
              View Equipment →
            </a>
          </div>
        </div>
      </div>
    `;
  };

  const newArrivalsHtml = newArrivals.length > 0
    ? newArrivals.map((p) => mapProductCard(p, "New Arrival")).join("")
    : `<p style="color: #78716c; font-size: 13px;">Check our store for the latest additions.</p>`;

  const trendingHtml = trending.length > 0
    ? trending.map((p) => mapProductCard(p, "Trending Tool")).join("")
    : "";

  const unsubscribeUrl = `${apiUrl}/store/newsletter/unsubscribe?email=${encodeURIComponent(email)}&business=${encodeURIComponent(businessId)}`;

  const subject = isWelcome
    ? "Welcome to Oceanic Tools Monger • New Arrivals & Equipment Updates"
    : "Latest Equipment Digest & Trending Tools • Oceanic Tools Monger";

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${subject}</title>
    </head>
    <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #fafaf9; margin: 0; padding: 24px 12px; color: #1c1917;">
      <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 24px; border: 1px solid #e7e5e4; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.04);">
        
        <!-- Header -->
        <div style="background-color: #1c1917; padding: 32px 24px; text-align: center; color: #ffffff;">
          <h1 style="margin: 0; font-size: 24px; font-weight: 900; letter-spacing: -0.02em; color: #ffffff;">
            Oceanic <span style="color: #fb923c;">Tools Monger</span>
          </h1>
          <p style="margin: 6px 0 0 0; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.2em; color: #fed7aa;">
            Heavy Industrial Tools & Jobsite Equipment
          </p>
        </div>

        <!-- Hero Welcome -->
        <div style="padding: 28px 24px 16px 24px; text-align: center; background-color: #fff7ed; border-bottom: 1px solid #ffedd5;">
          <span style="font-size: 28px; display: inline-block; margin-bottom: 8px;">⚡</span>
          <h2 style="margin: 0 0 8px 0; font-size: 20px; font-weight: 800; color: #1c1917;">
            ${isWelcome ? "You're In The Loop!" : "Fresh Equipment Updates"}
          </h2>
          <p style="margin: 0; font-size: 13px; color: #57534e; line-height: 1.6; max-width: 480px; margin: 0 auto;">
            ${isWelcome
              ? "Thank you for subscribing to Oceanic Tools Monger. You will receive direct updates on authentic new arrivals, restocked machinery, tool guides, and exclusive trade discounts."
              : "Here is your curated digest of the latest industrial equipment and trending tools at Oceanic Tools Monger."}
          </p>
        </div>

        <!-- Content Area -->
        <div style="padding: 24px;">
          
          <!-- Section 1: New Arrivals -->
          <div style="margin-bottom: 24px;">
            <div style="display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 12px;">
              <h3 style="margin: 0; font-size: 16px; font-weight: 800; color: #1c1917; text-transform: uppercase; letter-spacing: 0.05em;">
                ✨ Latest New Arrivals
              </h3>
              <a href="${storeUrl}/store?badge=NEW" style="font-size: 12px; font-weight: 700; color: #ea580c; text-decoration: none;">
                View all new →
              </a>
            </div>
            ${newArrivalsHtml}
          </div>

          <!-- Section 2: Trending Equipment -->
          ${trendingHtml ? `
          <div style="margin-bottom: 24px;">
            <div style="display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 12px;">
              <h3 style="margin: 0; font-size: 16px; font-weight: 800; color: #1c1917; text-transform: uppercase; letter-spacing: 0.05em;">
                🔥 Trending On Job Sites
              </h3>
              <a href="${storeUrl}/store" style="font-size: 12px; font-weight: 700; color: #ea580c; text-decoration: none;">
                Browse store →
              </a>
            </div>
            ${trendingHtml}
          </div>
          ` : ""}

          <!-- Catalog CTA Banner -->
          <div style="background-color: #1c1917; border-radius: 16px; padding: 24px; text-align: center; color: #ffffff; margin-top: 12px;">
            <h3 style="margin: 0 0 6px 0; font-size: 17px; font-weight: 800; color: #ffffff;">
              Over 700+ Authentic Tools In Stock
            </h3>
            <p style="margin: 0 0 16px 0; font-size: 12px; color: #a8a29e;">
              From cordless brushless sets to workshop compressors and certified safety footwear.
            </p>
            <a href="${storeUrl}/store" style="display: inline-block; background-color: #ea580c; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 800; padding: 12px 28px; border-radius: 12px;">
              Shop The Complete Store →
            </a>
          </div>

        </div>

        <!-- Footer & Unsubscribe -->
        <div style="background-color: #f5f5f4; border-top: 1px solid #e7e5e4; padding: 20px 24px; text-align: center; font-size: 11px; color: #a8a29e; line-height: 1.6;">
          <p style="margin: 0 0 6px 0;">
            <strong>Oceanic Tools Monger</strong> • Industrial Heavy Equipment & Hardware
          </p>
          <p style="margin: 0 0 8px 0;">
            You received this email because you subscribed to equipment updates on our website.
          </p>
          <p style="margin: 0;">
            <a href="${unsubscribeUrl}" style="color: #78716c; text-decoration: underline;">
              Unsubscribe from updates
            </a>
            &nbsp;•&nbsp;
            <a href="${storeUrl}/track-order" style="color: #78716c; text-decoration: underline;">
              Track Orders
            </a>
            &nbsp;•&nbsp;
            <a href="${storeUrl}/wishlist" style="color: #78716c; text-decoration: underline;">
              My Wishlist
            </a>
          </p>
        </div>

      </div>
    </body>
    </html>
  `;

  const text = `
Oceanic Tools Monger - Equipment Updates & Exclusive Offers

${isWelcome ? "Thank you for subscribing to Oceanic Tools Monger!" : "Latest Equipment Digest"}
You will receive updates on new arrivals, trending tools, and exclusive trade offers.

Check out our latest new arrivals and trending equipment:
${newArrivals.map((p) => `- ${p.name} (SKU: ${p.sku}) - ₦${Number(p.sellingPrice).toLocaleString()} -> ${storeUrl}/product/${p.sku}`).join("\n")}

Browse all 700+ authentic tools: ${storeUrl}/store

Unsubscribe anytime: ${unsubscribeUrl}
  `.trim();

  return sendEmail({
    businessId,
    to: email,
    subject,
    text,
    html,
    kind: isWelcome ? "NEWSLETTER_WELCOME" : "NEWSLETTER_DIGEST",
  });
}
