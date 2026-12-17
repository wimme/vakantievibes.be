function escapeAttribute(value) {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
}

export function externalEmbeds(options) {
  return (tree) => {
    function visit(node) {
      if (node.type === 'html' && node.value.includes('<iframe')) {
        node.value = node.value.replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/g, (iframe) => {
          if (!/\bclass="alltrails"/.test(iframe)) {
            if (/alltrails\.com/i.test(iframe)) throw new Error('AllTrails iframe must use class="alltrails".');
            return iframe;
          }
          const src = iframe.match(/\bsrc="([^"]+)"/)?.[1];
          if (!src) throw new Error('AllTrails iframe is missing its source.');
          const url = new URL(src.replaceAll('&amp;', '&'));
          if (url.protocol !== 'https:' || url.hostname !== 'www.alltrails.com' || !url.pathname.startsWith('/widget/trail/')) {
            throw new Error(`Invalid AllTrails widget URL: ${src}`);
          }
          const link = new URL(url);
          link.pathname = link.pathname.replace('/widget/trail/', '/trail/');
          const inactive = iframe.replace(/\bsrc="[^"]+"/, `data-src="${escapeAttribute(url.href)}" hidden`);
          return `<div class="external-embed" data-trail-embed><div class="external-consent" data-trail-consent><p>${options.description} <a href="/privacy/">${options.privacy}</a></p><p><a href="${escapeAttribute(link.href)}">${options.link}</a></p><button class="button button-outline" type="button" data-trail-load hidden>${options.load}</button></div>${inactive}</div>`;
        });
      }
      for (const child of node.children ?? []) visit(child);
    }
    visit(tree);
  };
}
