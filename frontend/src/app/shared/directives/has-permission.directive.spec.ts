import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../core/services/auth.service';
import { HasPermissionDirective } from './has-permission.directive';

@Component({
  standalone: true,
  imports: [HasPermissionDirective],
  template: `
    <p id="single" *appHasPermission="'SALES_CREATE'">single</p>
    <p id="any" *appHasPermission="['DASHBOARD_SALES', 'DASHBOARD_VIEW']">any</p>
    <p id="all" *appHasPermission="['DASHBOARD_SALES', 'DASHBOARD_VIEW']; mode: 'all'">all</p>
  `
})
class HostComponent {}

describe('HasPermissionDirective', () => {
  const granted = signal<string[]>([]);

  const present = (fixture: { nativeElement: HTMLElement }, id: string): boolean => !!fixture.nativeElement.querySelector('#' + id);

  beforeEach(() => {
    granted.set([]);
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [{ provide: AuthService, useValue: { hasPermission: (code: string) => granted().includes(code) } }]
    });
  });

  it('renders nothing until the user holds the permission, then reacts when permissions load', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    expect(present(fixture, 'single')).toBeFalse();

    granted.set(['SALES_CREATE']);
    fixture.detectChanges();
    expect(present(fixture, 'single')).toBeTrue();

    granted.set([]);
    fixture.detectChanges();
    expect(present(fixture, 'single')).toBeFalse();
  });

  it('"any" mode needs one of the permissions, "all" mode needs every one', () => {
    const fixture = TestBed.createComponent(HostComponent);
    granted.set(['DASHBOARD_VIEW']);
    fixture.detectChanges();
    expect(present(fixture, 'any')).toBeTrue();
    expect(present(fixture, 'all')).toBeFalse();

    granted.set(['DASHBOARD_VIEW', 'DASHBOARD_SALES']);
    fixture.detectChanges();
    expect(present(fixture, 'all')).toBeTrue();
  });
});
