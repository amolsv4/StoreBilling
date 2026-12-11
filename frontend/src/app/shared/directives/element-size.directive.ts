import { Directive, ElementRef, OnDestroy, OnInit, inject, signal } from '@angular/core';

/**
 * Exposes an element's content-box size as signals (via ResizeObserver) so SVG charts can draw to the
 * exact pixel width of their card and re-draw when it resizes (sidebar collapse, rotation, window).
 * Usage: `<div appElementSize #size="appElementSize">` then `size.width()`.
 */
@Directive({
  selector: '[appElementSize]',
  exportAs: 'appElementSize',
  standalone: true
})
export class ElementSizeDirective implements OnInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private observer?: ResizeObserver;

  readonly width = signal(0);
  readonly height = signal(0);

  ngOnInit(): void {
    const element = this.host.nativeElement;
    this.width.set(element.clientWidth);
    this.height.set(element.clientHeight);
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    this.observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (box) {
        this.width.set(Math.round(box.width));
        this.height.set(Math.round(box.height));
      }
    });
    this.observer.observe(element);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }
}
