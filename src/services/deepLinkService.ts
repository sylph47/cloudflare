import { apiClient } from '../api/client';
import { API_ENDPOINTS } from '../api/endpoints';

export interface SeoMetadata {
  title: string;
  description: string;
  image?: string;
  ogType: string;
  canonicalUrl: string;
  siteName: string;
  twitterCard: string;
}

export interface DeepLinkResolution {
  success: boolean;
  entityType: 'tournament' | 'team' | 'player' | 'organizer' | 'match' | 'invite';
  entityId: string;
  slug: string;
  canonicalUrl: string;
  shareUrl: string;
  isCanonical: boolean;
  redirectUrl?: string | null;
  visibility: string;
  metadata: SeoMetadata;
  entity: any;
}

class DeepLinkService {
  /**
   * Slugify utility for frontend URL handling
   */
  slugify(text: string): string {
    if (!text) return '';
    return text
      .toString()
      .toLowerCase()
      .trim()
      .replace(/\s+/g, '-')
      .replace(/[^\w\-]+/g, '')
      .replace(/\-\-+/g, '-')
      .replace(/^-+/, '')
      .replace(/-+$/, '');
  }

  /**
   * Resolve an identifier or slug via NestJS backend
   */
  async resolve(identifier: string, typeHint?: string): Promise<DeepLinkResolution | null> {
    try {
      const res = await apiClient.get<DeepLinkResolution>(API_ENDPOINTS.DEEP_LINK.RESOLVE, {
        params: {
          identifier,
          ...(typeHint ? { type: typeHint } : {}),
        },
      });
      return res.data;
    } catch (err) {
      console.warn('[DeepLinkService] Backend resolution failed or resource not found:', err);
      return null;
    }
  }

  /**
   * Get canonical share payload from NestJS backend
   */
  async getSharePayload(type: string, idOrSlug: string): Promise<{ canonicalUrl: string; shareUrl: string; metadata?: SeoMetadata } | null> {
    try {
      const res = await apiClient.get(API_ENDPOINTS.DEEP_LINK.SHARE(type, idOrSlug));
      return res.data;
    } catch (err) {
      const origin = window.location.origin;
      const slug = this.slugify(idOrSlug);
      const fallbackUrl = `${origin}/${type}s/${slug}`;
      return {
        canonicalUrl: fallbackUrl,
        shareUrl: fallbackUrl,
      };
    }
  }

  /**
   * Copies canonical link to clipboard
   */
  async copyShareLink(type: string, idOrSlug: string): Promise<string> {
    const payload = await this.getSharePayload(type, idOrSlug);
    const urlToCopy = payload?.canonicalUrl || `${window.location.origin}/${type}s/${idOrSlug}`;
    
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(urlToCopy);
    } else {
      const textArea = document.createElement("textarea");
      textArea.value = urlToCopy;
      textArea.style.position = "fixed";
      textArea.style.opacity = "0";
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      document.execCommand("copy");
      document.body.removeChild(textArea);
    }
    
    return urlToCopy;
  }

  /**
   * Update HTML head with SEO tags, OpenGraph, Twitter Cards, and canonical tags
   */
  updateHeadMetadata(metadata: Partial<SeoMetadata>) {
    if (typeof document === 'undefined') return;

    if (metadata.title) {
      document.title = metadata.title;
      this.setMetaTag('property', 'og:title', metadata.title);
      this.setMetaTag('name', 'twitter:title', metadata.title);
    }

    if (metadata.description) {
      this.setMetaTag('name', 'description', metadata.description);
      this.setMetaTag('property', 'og:description', metadata.description);
      this.setMetaTag('name', 'twitter:description', metadata.description);
    }

    if (metadata.image) {
      this.setMetaTag('property', 'og:image', metadata.image);
      this.setMetaTag('name', 'twitter:image', metadata.image);
    }

    if (metadata.canonicalUrl) {
      this.setMetaTag('property', 'og:url', metadata.canonicalUrl);
      this.setCanonicalLink(metadata.canonicalUrl);
    }

    if (metadata.ogType) {
      this.setMetaTag('property', 'og:type', metadata.ogType);
    }

    if (metadata.twitterCard) {
      this.setMetaTag('name', 'twitter:card', metadata.twitterCard);
    }

    this.setMetaTag('property', 'og:site_name', metadata.siteName || 'BracTrac');
  }

  private setMetaTag(attrName: 'name' | 'property', attrValue: string, content: string) {
    let element = document.head.querySelector(`meta[${attrName}="${attrValue}"]`);
    if (!element) {
      element = document.createElement('meta');
      element.setAttribute(attrName, attrValue);
      document.head.appendChild(element);
    }
    element.setAttribute('content', content);
  }

  private setCanonicalLink(url: string) {
    let link = document.head.querySelector('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.setAttribute('rel', 'canonical');
      document.head.appendChild(link);
    }
    link.setAttribute('href', url);
  }
}

export const deepLinkService = new DeepLinkService();
