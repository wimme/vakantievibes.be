import { parseFragment, serialize } from 'parse5';
import { proxyImageSrcset, proxyImageUrl } from './images.ts';

const proxyPrefix = 'https://img.vakantievibes.be/';
const contentSizes = '(max-width: 700px) calc(100vw - 40px), 720px';
const gallerySizes = '(max-width: 530px) calc(100vw - 40px), (max-width: 700px) calc(50vw - 26px), 354px';
const portraitSizes = '(max-width: 440px) 240px, 280px';

export function responsiveImages() {
  return (tree) => {
    function visit(node) {
      if (node.type === 'image' && node.url.startsWith(proxyPrefix)) {
        const source = node.url;
        node.url = proxyImageUrl(source, 800);
        node.data ??= {};
        node.data.hProperties ??= {};
        node.data.hProperties.srcSet ??= proxyImageSrcset(source);
        node.data.hProperties.sizes ??= contentSizes;
      }
      if (node.type === 'html' && /<img\b/i.test(node.value)) {
        const fragment = parseFragment(node.value);
        let changed = false;
        function visitHtml(element, inGallery = false) {
          const attrs = element.attrs ?? [];
          const get = (name) => attrs.find((attribute) => attribute.name === name);
          const classes = get('class')?.value.split(/\s+/) ?? [];
          const gallery = inGallery || classes.includes('guide-gallery');
          const source = get('src');
          if (element.tagName === 'img' && source?.value.startsWith(proxyPrefix)) {
            const original = source.value;
            source.value = proxyImageUrl(original, 800);
            if (!get('srcset')) attrs.push({ name: 'srcset', value: proxyImageSrcset(original) });
            if (!get('sizes')) attrs.push({ name: 'sizes', value: classes.includes('information-portrait') ? portraitSizes : gallery ? gallerySizes : contentSizes });
            changed = true;
          }
          for (const child of element.childNodes ?? []) visitHtml(child, gallery);
        }
        visitHtml(fragment);
        if (changed) node.value = serialize(fragment);
      }
      for (const child of node.children ?? []) visit(child);
    }
    visit(tree);
  };
}
