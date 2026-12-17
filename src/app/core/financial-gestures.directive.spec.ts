import { ElementRef } from '@angular/core';
import { LongPressDirective, PinchZoomDirective } from './financial-gestures.directive';
describe('Gestos sobre información financiera real',()=>{
 afterEach(()=>vi.useRealTimers());
 it('emite long-press después de 800 ms y cancela al mover o destruir',()=>{
  vi.useFakeTimers();const d=new LongPressDirective(),listener=vi.fn();d.appLongPress.subscribe(listener);
  d.start({clientX:1,clientY:1} as PointerEvent);vi.advanceTimersByTime(799);expect(listener).not.toHaveBeenCalled();vi.advanceTimersByTime(1);expect(listener).toHaveBeenCalledTimes(1);
  d.start({clientX:1,clientY:1} as PointerEvent);d.move({clientX:12,clientY:1} as PointerEvent);vi.advanceTimersByTime(1000);expect(listener).toHaveBeenCalledTimes(1);
  d.start({clientX:1,clientY:1} as PointerEvent);d.ngOnDestroy();vi.advanceTimersByTime(1000);expect(listener).toHaveBeenCalledTimes(1);
 });
 it('limita y restablece el zoom del comprobante',()=>{const d=new PinchZoomDirective(new ElementRef(document.createElement('pre')));d.zoom(10);expect(d.scale).toBe(5);d.reset();expect(d.scale).toBe(1);});
});
