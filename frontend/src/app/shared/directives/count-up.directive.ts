import { Directive, ElementRef, OnDestroy, effect, inject, input } from '@angular/core';

/**
 * Animates a number from its previous value to the new one (~0.7s ease-out). Renders the final value
 * immediately for users who prefer reduced motion, and always leaves the exact formatted final value in the
 * DOM. Usage: `<span [appCountUp]="total" [countUpFormat]="fmt"></span>`.
 */
@Directive({
  selector: '[appCountUp]',
  standalone: true
})
export class CountUpDirective implements OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly appCountUp = input.required<number>();
  readonly countUpFormat = input<(value: number) => string>((value) => String(Math.round(value)));
  readonly countUpDuration = input(700);

  private current = 0;
  private frame: number | null = null;

  constructor() {
    effect(() => {
      const target = this.appCountUp();
      const format = this.countUpFormat();
      const duration = this.countUpDuration();
      this.run(target, format, duration);
    });
  }

  ngOnDestroy(): void {
    this.cancel();
  }

  private run(target: number, format: (value: number) => string, duration: number): void {
    this.cancel();
    const element = this.host.nativeElement;
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = this.current;
    if (reduced || duration <= 0 || start === target || typeof requestAnimationFrame !== 'function') {
      this.current = target;
      element.textContent = format(target);
      return;
    }
    const startedAt = performance.now();
    const step = (now: number): void => {
      const progress = Math.min(1, (now - startedAt) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      this.current = start + (target - start) * eased;
      element.textContent = format(progress === 1 ? target : this.current);
      this.frame = progress < 1 ? requestAnimationFrame(step) : null;
    };
    this.frame = requestAnimationFrame(step);
  }

  private cancel(): void {
    if (this.frame !== null) {
      cancelAnimationFrame(this.frame);
      this.frame = null;
    }
  }
}
