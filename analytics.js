/*
 * benbelity.com — GA4 interaction tracking (shared by all pages).
 * Sends named GA4 events for contact clicks, a few internal journeys between
 * content and service pages, and a 50% scroll on the two long guides.
 * - Uses the gtag already on the page; does nothing if gtag is missing or blocked.
 * - Does not touch Google Ads conversions (the existing onclick handlers keep doing that).
 * - Links already tracked by trackAndGo() on coaching/crossroads are skipped, so each click is counted once.
 * - Every event is routed to GA4 only (send_to), so nothing here reaches Google Ads.
 * - Sends no personal data: no link text, no WhatsApp message text, no email address.
 * - The privacy page is excluded from contact events (its email link is not a sales enquiry).
 */
(function () {
  'use strict';

  var PAGE = location.pathname.split('/').pop().replace(/\.html$/, '') || 'index';

  var SERVICE_BY_PAGE = {
    'finance-mentoring': 'mentoring',
    'finance-career': 'mentoring',
    'fractional-cfo': 'cfo',
    'cfo-value': 'cfo',
    'coaching': 'manager',
    'crossroads': 'career',
    'index': 'general',
    'privacy': 'general'
  };
  var SERVICE = SERVICE_BY_PAGE[PAGE] || 'general';
  var GA4_ID = 'G-6JPMQNBQXJ';

  // Internal journeys worth measuring: "<from page>><to page>" -> event name
  var JOURNEYS = {
    'finance-career>finance-mentoring': 'finance_career_to_mentoring',
    'finance-mentoring>finance-career': 'mentoring_to_finance_career',
    'cfo-value>fractional-cfo': 'cfo_value_to_service'
  };

  function send(name, params) {
    if (typeof window.gtag !== 'function') return;
    params = params || {};
    params.page_name = PAGE;
    params.send_to = GA4_ID;
    window.gtag('event', name, params);
  }

  // Where on the page the clicked link sits: header / floating / top / middle / bottom
  function ctaLocation(el) {
    if (el.closest('nav') || el.closest('header.top')) return 'header';
    var node = el;
    while (node && node !== document.body) {
      if (window.getComputedStyle(node).position === 'fixed') return 'floating';
      node = node.parentElement;
    }
    var rect = el.getBoundingClientRect();
    var y = rect.top + window.pageYOffset;
    var h = Math.max(document.documentElement.scrollHeight, 1);
    var ratio = y / h;
    if (ratio < 0.25) return 'top';
    if (ratio < 0.75) return 'middle';
    return 'bottom';
  }

  function sectionOf(el) {
    var sec = el.closest('section[id], header[id], footer[id]');
    return sec ? sec.id : (el.closest('footer') ? 'footer' : (el.closest('header') ? 'hero' : 'other'));
  }

  function internalTarget(a) {
    var url;
    try { url = new URL(a.getAttribute('href'), location.href); } catch (e) { return null; }
    if (url.protocol !== 'http:' && url.protocol !== 'https:' && url.protocol !== 'file:') return null;
    if (url.protocol !== 'file:' && url.host !== location.host &&
        url.hostname.replace(/^www\./, '') !== 'benbelity.com') return null;
    var p = url.pathname.split('/').pop().replace(/\.html$/, '');
    return p || 'index';
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    var isWhatsApp = /^https?:\/\/(wa\.me|api\.whatsapp\.com)\//i.test(href);
    var isEmail = /^mailto:/i.test(href);

    if (isWhatsApp || isEmail) {
      // coaching.html / crossroads.html already send manager_* / career_* events via trackAndGo()
      var onclick = a.getAttribute('onclick') || '';
      if (onclick.indexOf('trackAndGo') !== -1) return;
      // privacy.html: the email there is for privacy requests, not a sales enquiry
      if (PAGE === 'privacy') return;

      var method = isWhatsApp ? 'whatsapp' : 'email';
      var name;
      if (PAGE === 'finance-mentoring' && a.closest('#for-managers')) {
        name = 'mentoring_org_contact';
      } else {
        name = SERVICE + '_' + method + '_click';
      }
      send(name, {
        service: SERVICE,
        contact_method: method,
        cta_location: ctaLocation(a),
        cta_section: sectionOf(a)
      });
      return;
    }

    var target = internalTarget(a);
    if (!target || target === PAGE) return;
    var journey = JOURNEYS[PAGE + '>' + target];
    if (journey) {
      send(journey, {
        service: SERVICE_BY_PAGE[target] || 'general',
        link_target: target,
        cta_location: ctaLocation(a),
        cta_section: sectionOf(a)
      });
    }
  });

  // 50% scroll on the long guides, as its own event (guide_scroll_50). GA4 enhanced measurement
  // keeps sending its own "scroll" event at 90%. Fires once per page load.
  if (PAGE === 'finance-career' || PAGE === 'cfo-value') {
    var sent50 = false;
    var onScroll = function () {
      if (sent50) return;
      var doc = document.documentElement;
      var max = doc.scrollHeight - window.innerHeight;
      if (max <= 0) return;
      if (window.pageYOffset / max >= 0.5) {
        sent50 = true;
        window.removeEventListener('scroll', onScroll);
        send('guide_scroll_50', { percent_scrolled: 50, service: SERVICE });
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
  }
})();
