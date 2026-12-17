import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterModule } from '@angular/router';
import { IonicStorageModule } from '@ionic/storage-angular';

import { HomePageModule } from './home.module';
import { HomePage } from './home.page';
import { BLUETOOTH_SHARE, type PairedDevice } from '../bluetooth-share';

const BluetoothShare = {
      requestAccess: vi.fn(),
      pairedDevices: vi.fn(),
      stopListening: vi.fn(),
    };

describe('HomePage', () => {
  let component: HomePage;
  let fixture: ComponentFixture<HomePage>;
  let bluetooth: {
    requestAccess: ReturnType<typeof vi.fn>;
    pairedDevices: ReturnType<typeof vi.fn>;
    startListening: ReturnType<typeof vi.fn>;
    stopListening: ReturnType<typeof vi.fn>;
    sendSimulation: ReturnType<typeof vi.fn>;
    addListener: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    bluetooth = {
      requestAccess: vi.fn(),
      pairedDevices: vi.fn(),
      startListening: vi.fn(),
      stopListening: vi.fn(),
      sendSimulation: vi.fn(),
      addListener: vi.fn(),
    };
    await TestBed.configureTestingModule({
      imports: [HomePageModule, IonicStorageModule.forRoot(), RouterModule.forRoot([])],
      providers: [{provide: BLUETOOTH_SHARE, useValue: BluetoothShare}],
    }).compileComponents();

    fixture = TestBed.createComponent(HomePage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders paired devices and enables controls when the native response arrives', async () => {
    Object.defineProperty(component, 'bluetoothAvailable', { value: true });
    component.bluetoothPanelOpen = true;
    fixture.detectChanges();
    bluetooth.requestAccess.mockResolvedValue({ granted: true });
    let finish!: (value: { devices: PairedDevice[] }) => void;
    bluetooth.pairedDevices.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    const button: HTMLElement & { disabled: boolean } = Array.from(
      fixture.nativeElement.querySelectorAll('ion-button') as NodeListOf<HTMLElement & { disabled: boolean }>,
    ).find(element => element.textContent?.includes('Cargar dispositivos'))!;

    const load = vi.spyOn(component, 'loadPairedDevices');
    button.click();
    await fixture.whenStable();
    expect(button.disabled).toBe(true);
    finish({ devices: [{ address: 'AA:BB:CC:DD:EE:FF', name: 'Teléfono receptor' }] });
    await load.mock.results[0].value;
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('ion-select-option')?.textContent).toContain('Teléfono receptor');
    expect(button.disabled).toBe(false);
    expect(fixture.nativeElement.querySelector('.bluetooth-status')?.textContent).toContain('Selecciona el teléfono receptor');
  });

  it('renders native errors and enables controls without reopening the panel', async () => {
    Object.defineProperty(component, 'bluetoothAvailable', { value: true });
    component.bluetoothPanelOpen = true;
    fixture.detectChanges();
    bluetooth.requestAccess.mockResolvedValue({ granted: true });
    bluetooth.pairedDevices.mockRejectedValue(new Error('Activa Bluetooth en los ajustes del teléfono.'));

    await component.loadPairedDevices();
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('.bluetooth-status')?.textContent).toContain('Activa Bluetooth');
    expect(component.bluetoothBusy).toBe(false);
  });
});
