import { Directive, ElementRef, EventEmitter, HostListener, OnDestroy, Output } from '@angular/core';

@Directive({selector:'[appLongPress]',standalone:true})
export class LongPressDirective implements OnDestroy {
 @Output() appLongPress=new EventEmitter<void>();
 private timer?:ReturnType<typeof setTimeout>;private x=0;private y=0;private pressed=false;
 @HostListener('pointerdown',['$event']) start(e:PointerEvent):void {this.cancel();this.pressed=false;if(e.button>0)return;this.x=e.clientX;this.y=e.clientY;this.timer=setTimeout(()=>{this.pressed=true;this.appLongPress.emit();this.timer=undefined;},800);}
 @HostListener('pointermove',['$event']) move(e:PointerEvent):void {if(Math.abs(e.clientX-this.x)>10||Math.abs(e.clientY-this.y)>10)this.cancel();}
 @HostListener('pointerup') @HostListener('pointercancel') @HostListener('pointerleave') cancel():void {if(this.timer)clearTimeout(this.timer);this.timer=undefined;}
 @HostListener('click',['$event']) click(e:MouseEvent):void {if(this.pressed&&e.detail){this.pressed=false;e.preventDefault();e.stopImmediatePropagation();}}
 @HostListener('contextmenu',['$event']) context(e:Event):void {if(this.timer||this.pressed)e.preventDefault();}
 ngOnDestroy():void {this.cancel();}
}

@Directive({selector:'[appPinchZoom]',exportAs:'pinchZoom',standalone:true,host:{'[style.touch-action]':'"none"'}})
export class PinchZoomDirective {
 private points=new Map<number,PointerEvent>();private distance=0;private initial=1;scale=1;
 constructor(private el:ElementRef<HTMLElement>) {}
 @HostListener('pointerdown',['$event']) start(e:PointerEvent):void {this.el.nativeElement.setPointerCapture(e.pointerId);this.points.set(e.pointerId,e);if(this.points.size===2){this.distance=this.span();this.initial=this.scale;}}
 @HostListener('pointermove',['$event']) move(e:PointerEvent):void {
  const previous=this.points.get(e.pointerId);
  if(!previous)return;
  this.points.set(e.pointerId,e);
  if(this.points.size===2&&this.distance>0)this.zoom(this.initial*this.span()/this.distance);
  if(this.points.size===1&&this.scale>1)this.el.nativeElement.scrollBy(previous.clientX-e.clientX,previous.clientY-e.clientY);
 }
 @HostListener('pointerup',['$event']) @HostListener('pointercancel',['$event']) @HostListener('lostpointercapture',['$event']) end(e:PointerEvent):void {this.points.delete(e.pointerId);this.distance=0;}
 private span():number {const [a,b]=Array.from(this.points.values());return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);}
 zoom(value:number):void {this.scale=Math.max(1,Math.min(5,value));this.el.nativeElement.style.fontSize=`${this.scale}em`;}
 @HostListener('dblclick') reset():void {this.zoom(1);}
}
