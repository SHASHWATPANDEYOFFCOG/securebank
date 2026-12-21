import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { Account, Payee, TransferResponse } from '../../core/models/api.models';
import { AccountService, PayeeService, TransferService } from '../../core/services/banking.services';
import { TransferComponent } from './transfer.component';

describe('TransferComponent', () => {
  let fixture: ComponentFixture<TransferComponent>;
  let el: HTMLElement;
  let transfers: jasmine.SpyObj<TransferService>;
  let dialog: { open: jasmine.Spy };
  let router: Router;

  const account: Account = {
    id: 1, accountNumber: '502100001001', maskedAccountNumber: '****1001', accountType: 'SAVINGS', balance: 100000,
    reservedBalance: 0, currency: 'INR', status: 'ACTIVE', createdAt: '2026-01-01T00:00:00Z',
  };
  const payee: Payee = {
    id: 7, accountNumber: '502100002001', maskedAccountNumber: '****2001', nickname: 'Rahul', maskedName: 'R****l V****a',
    addedAt: '2026-01-01T00:00:00Z', firstTransferAt: '2026-02-01T00:00:00Z', newPayee: false, flagged: false,
  };
  const result = (outcome: TransferResponse['outcome']): TransferResponse => ({
    outcome, referenceId: 'ref-123', status: outcome === 'COMPLETED' ? 'SUCCESS' : 'PENDING', amount: 500,
    fromAccount: '****1001', toAccount: '****2001', receiverName: 'R****l V****a', timestamp: '2026-06-01T00:00:00Z',
  });

  const click = (text: string) => {
    const button = Array.from(el.querySelectorAll('button')).find(b => b.textContent?.includes(text));
    if (!button) throw new Error(`No button "${text}"`);
    button.click();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    transfers = jasmine.createSpyObj<TransferService>('TransferService', ['send', 'limits']);
    transfers.limits.and.returnValue(of({ dailyLimit: 200000, usedToday: 0, remainingToday: 200000 }));
    dialog = { open: jasmine.createSpy('open').and.returnValue({ afterClosed: () => of(result('COMPLETED')) }) };

    await TestBed.configureTestingModule({
      imports: [TransferComponent],
      providers: [
        provideRouter([]),
        { provide: AccountService, useValue: { list: () => of([account]) } },
        { provide: PayeeService, useValue: { list: () => of([payee]) } },
        { provide: TransferService, useValue: transfers },
        { provide: MatDialog, useValue: dialog },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(TransferComponent);
    el = fixture.nativeElement;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  function walkToReview(amount: string): void {
    click('Continue');                          // from account preselected
    click('Rahul');                             // choose payee
    click('Continue');
    const input = el.querySelector<HTMLInputElement>('input[formcontrolname=amount]')!;
    input.value = amount;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    click('Continue');
  }

  it('preselects the first active account and shows four steps', () => {
    expect(el.querySelectorAll('.stepper li').length).toBe(4);
    expect(el.querySelector('.option.selected')?.textContent).toContain('1001');
  });

  it('blocks continuing when the amount exceeds the balance', () => {
    click('Continue');
    click('Rahul');
    click('Continue');
    const input = el.querySelector<HTMLInputElement>('input[formcontrolname=amount]')!;
    input.value = '250000';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const continueBtn = Array.from(el.querySelectorAll('button')).find(b => b.textContent?.includes('Continue'))!;
    expect(continueBtn.disabled).toBeTrue();
    expect(el.textContent).toContain('more than the available balance');
  });

  it('sends the transfer and routes to the status page when it completes', () => {
    transfers.send.and.returnValue(of(result('COMPLETED')));
    walkToReview('500');
    expect(el.textContent).toContain('Scam Shield will check this payment');
    click('Send');

    expect(transfers.send).toHaveBeenCalledWith({
      fromAccountNumber: '502100001001', toAccountNumber: '502100002001', amount: 500, description: undefined,
    });
    expect(router.navigate).toHaveBeenCalledWith(['/transfers', 'ref-123']);
    expect(dialog.open).not.toHaveBeenCalled();
  });

  it('opens the Scam Shield warning when the backend asks for confirmation', () => {
    transfers.send.and.returnValue(of(result('CONFIRMATION_REQUIRED')));
    walkToReview('45000');
    click('Send');
    expect(dialog.open).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/transfers', 'ref-123']);
  });

  it('shows the backend error inline and stays on the review step', () => {
    transfers.send.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 422, error: { message: 'This exceeds your daily transfer limit of Rs. 2,00,000.00.' },
    })));
    walkToReview('500');
    click('Send');
    expect(el.querySelector('.alert.danger')?.textContent).toContain('daily transfer limit');
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
