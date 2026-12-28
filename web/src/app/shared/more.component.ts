import { Component, ElementRef, EventEmitter, Input, NgZone, OnDestroy, OnInit, Output, inject, signal } from '@angular/core';

/**
 * Draws a long list in parts. Drawing 2,000 rows at once freezes a phone for seconds; searching, totals and "select all" still use the whole list.
 * Use with <pc-more [left]="list.left()" (more)="list.more()" /> under the rows.
 */
export class InParts<T> {
  private readonly limit = signal(60);
  constructor(private readonly all: () => T[]) {}
  rows(): T[] { return this.all().slice(0, this.limit()); }
  left(): number { return Math.max(0, this.all().length - this.limit()); }
  more(): void { this.limit.update(n => n + 60); }
}

/** Loads the next part shortly before the person scrolls to the end. Also a button, for keyboards and screen readers. */
@Component({
  selector: 'pc-more',
  standalone: true,
  template: `@if (left > 0) { <button type="button" class="btn sm" (click)="more.emit()">Show more ({{ left }})</button> }`,
  styles: [`:host { display: flex; justify-content: center; min-height: 1px; } button { margin: .75rem 0; }`],
})
export class MoreComponent implements OnInit, OnDestroy {
  @Input({ required: true }) left = 0;
  @Output() readonly more = new EventEmitter<void>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly zone = inject(NgZone);
  private watcher?: IntersectionObserver;

  ngOnInit(): void {
    if (!('IntersectionObserver' in window)) return;
    this.watcher = new IntersectionObserver(seen => {
      if (!seen.some(s => s.isIntersecting) || this.left <= 0) return;
      this.zone.run(() => this.more.emit());
      // Still near the end after the new rows are drawn? Observing again asks once more.
      requestAnimationFrame(() => { this.watcher?.unobserve(this.host); this.watcher?.observe(this.host); });
    }, { rootMargin: '800px 0px' });
    this.watcher.observe(this.host);
  }

  ngOnDestroy(): void { this.watcher?.disconnect(); }
}
