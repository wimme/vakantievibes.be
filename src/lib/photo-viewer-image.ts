interface PhotoViewerLabels {
  loading: string;
  error: string;
}

export function createPhotoViewerImage(image: HTMLImageElement, status: HTMLElement, labels: PhotoViewerLabels) {
  let revision = 0;

  function clear() {
    revision++;
    image.hidden = true;
    image.removeAttribute('srcset');
    image.removeAttribute('src');
    status.hidden = true;
    status.textContent = '';
  }

  function load(src: string, srcset: string, alt: string) {
    clear();
    const current = revision;
    status.textContent = labels.loading;
    status.hidden = false;
    image.alt = alt;
    image.srcset = srcset;
    image.src = src;
    void image.decode().then(() => {
      if (current !== revision) return;
      image.hidden = false;
      status.hidden = true;
      status.textContent = '';
    }, (error: unknown) => {
      if (current !== revision) return;
      status.textContent = labels.error;
      console.error('Could not load photo:', error);
    });
  }

  return { load, clear };
}
