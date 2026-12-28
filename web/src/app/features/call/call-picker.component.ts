import { Component, ElementRef, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CallStore } from '../../core/call.store';
import { Chat, chatMatches, chatPerson } from '../../core/chat/chat.models';
import { ChatStore } from '../../core/chat/chat.store';
import { IconComponent, avatarHue, initials } from '../../shared/icon.component';
import { InParts, MoreComponent } from '../../shared/more.component';

/** The call button at the top of the chat list: pick who to call, without opening their chat first. */
@Component({
  selector: 'pc-call-picker',
  standalone: true,
  imports: [FormsModule, IconComponent, MoreComponent],
  template: `
    <dialog #dlg class="dialog call-picker">
      <header class="panel-head"><h2>Voice call</h2>
        <button type="button" class="icon-btn" (click)="dlg.close()" aria-label="Close"><pc-icon name="close" [size]="18" /></button></header>
      <span class="search-field"><pc-icon name="search" [size]="16" /><input class="chat-filter" [ngModel]="query()" (ngModelChange)="query.set($event)" placeholder="Search by name or mobile number" aria-label="Search by name or mobile number" /></span>
      <ul class="call-people">
        @for (c of drawn.rows(); track c.id) {
          <li><button type="button" [disabled]="calls.busy()" (click)="call(c)" [attr.aria-label]="'Call ' + c.title">
            <span class="avatar" [style.--hue]="hue(c.title)" aria-hidden="true">@if (c.avatarUrl) { <img [src]="c.avatarUrl" alt="" /> } @else { {{ initials(c.title) }} }</span>
            <span class="call-who"><strong>{{ c.title }}</strong>@if (person(c); as p) { <small>{{ p.displayName }}@if (p.phone) {<span class="call-phone">{{ phone(p.phone) }}</span>}</small> }</span><pc-icon name="phone" [size]="22" /></button></li>
        } @empty { <li class="muted call-none">{{ query() ? 'No one with that name or number.' : 'Start a chat first, then you can call them here.' }}</li> }
        <li><pc-more [left]="drawn.left()" (more)="drawn.more()" /></li>
      </ul>
    </dialog>
  `,
})
export class CallPickerComponent {
  protected readonly calls = inject(CallStore);
  private readonly chats = inject(ChatStore);
  protected readonly hue = avatarHue;
  protected readonly initials = initials;
  @ViewChild('dlg', { static: true }) private dlg!: ElementRef<HTMLDialogElement>;
  protected readonly query = signal('');
  protected readonly people = computed(() => {
    const q = this.query();
    return this.chats.sortedChats().filter(c => c.kind !== 'group' && !c.blockState && !c.suspended && chatMatches(c, q));
  });
  protected readonly drawn = new InParts(() => this.people());
  protected person(c: Chat) { return chatPerson(c, this.query()); }
  protected phone(p: string): string { return p.replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2'); }
  open(): void { this.query.set(''); this.dlg.nativeElement.showModal(); }
  protected call(c: Chat): void { this.dlg.nativeElement.close(); void this.calls.call(c); }
}
