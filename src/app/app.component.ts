import { Component, OnInit } from '@angular/core';
import { OfflineService } from './offline.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  standalone: false,
})
export class AppComponent implements OnInit {
  constructor(private offline: OfflineService) {}

  ngOnInit(): void {
    void this.offline.start();
  }
}
