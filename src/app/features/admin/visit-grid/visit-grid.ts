import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ClientCaseService } from '../../../core/services/client-case/client-case.service';
import { AuthService } from '../../../core/services/auth/auth';
import { ClientCase } from '../../../core/models/client-case.model';

@Component({
  selector: 'app-visit-grid',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './visit-grid.html',
  styleUrl: './visit-grid.scss'
})
export class VisitGrid implements OnInit {
  private clientCaseService = inject(ClientCaseService);
  private authService = inject(AuthService);
  private router = inject(Router);

  cases: ClientCase[] = [];
  filteredCases: ClientCase[] = [];

  isLoading = true;
  startDate = '';
  endDate = '';

  ngOnInit() {
    this.cargarCasos();
  }

  cargarCasos() {
    this.isLoading = true;
    this.clientCaseService.getAllClientCases().subscribe({
      next: (data) => {
        this.cases = data;
        this.filteredCases = data;
        this.isLoading = false;
      },
      error: (err) => {
        console.error('Error al cargar casos:', err);
        this.isLoading = false;
      }
    });
  }

  aplicarFiltros() {
    this.filteredCases = this.cases.filter(c => {
      if (!c.assignedAt) return !this.startDate && !this.endDate;
      const itemTime = new Date(c.assignedAt).getTime();

      if (this.startDate && itemTime < new Date(this.startDate + 'T00:00:00').getTime()) {
        return false;
      }
      if (this.endDate && itemTime > new Date(this.endDate + 'T23:59:59').getTime()) {
        return false;
      }
      return true;
    });
  }

  limpiarFiltros() {
    this.startDate = '';
    this.endDate = '';
    this.filteredCases = this.cases;
  }

  irAAsignacion() {
    this.router.navigate(['/admin/asignacion']);
  }

  logout() {
    this.authService.logout().subscribe(() => {
      this.router.navigate(['/login']);
    });
  }
}