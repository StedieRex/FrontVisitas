import { Component, OnInit, ElementRef, ViewChild, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { VisitService, CreateVisitRequest } from '../../../core/services/visit/visit';
import { AuthService } from '../../../core/services/auth/auth';
import { ClientCaseService } from '../../../core/services/client-case/client-case.service';
import { ClientCase, ClientCaseDetail } from '../../../core/models/client-case.model';

@Component({
  selector: 'app-visit-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './visit-form.html',
  styleUrl: './visit-form.scss'
})
export class VisitForm implements OnInit {
  @ViewChild('fileInput') fileInput!: ElementRef;
  visitForm: FormGroup;

  // Catálogos y Datos
  availableAddresses: any[] = [];

  actionCodes: any[] = [];
  visitResults: any[] = [];
  noPaymentReasons: any[] = [];
  addressTypes: any[] = [];
  portfolios: any[] = [];

  selectedFile: File | null = null;
  isSubmitting = false;
  successMessage = '';
  errorMessage = '';

  photoPreview: string | null = null;

  private clientCaseService = inject(ClientCaseService);
  private cdr = inject(ChangeDetectorRef);

  clients: ClientCase[] = [];
  selectedClient: ClientCase | null = null;
  selectedCaseDetail: ClientCaseDetail | null = null;
  isLoadingAddress = false;
  addressErrorMessage = '';

  constructor(
    private fb: FormBuilder,
    private visitService: VisitService,
    private authService: AuthService,
    private router: Router
  ) {
    this.visitForm = this.fb.group({
      clientId: ['', Validators.required],
      addressId: [''],
      visitDate: ['', Validators.required],
      addressTypeId: ['', Validators.required],
      attendedBy: [''],
      kinship: [''],
      actionCodeId: ['', Validators.required],
      resultId: ['', Validators.required],
      noPaymentReasonId: [''],
      promiseDate: [''],
      promiseAmount: [''],
      propertyDescription: ['', Validators.required],
      comments: ['', Validators.required],
      businessActivity: [''],
      isOperating: ['SI', Validators.required],
      latitude: [{ value: '', disabled: true }],
      longitude: [{ value: '', disabled: true }],
      additionalContactName: [''],
      additionalContactPhone: [''],
      additionalContactEmail: ['']
    });
  }

  ngOnInit() {
    this.cargarDatos();
  }

  cargarDatos() {
    const agentId = this.authService.getUserId();
    if (!agentId) {
      console.error('No se encontró el ID del usuario autenticado.');
      return;
    }

    this.clientCaseService.getAssignedClientCasesByUserId(agentId).subscribe({
      next: (data) => {
        this.clients = data;
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Error al obtener casos asignados:', err)
    });

    this.visitService.getCatalogs().subscribe({
      next: (data) => {
        this.actionCodes = data.actionCodes;
        this.visitResults = data.visitResults;
        this.noPaymentReasons = data.noPaymentReasons;
        this.addressTypes = data.addressTypes;
        this.portfolios = data.portfolios;
        this.cdr.detectChanges();
      },
      error: (err) => console.error('Error al cargar catálogos:', err)
    });
  }

  onClientChange(event: any) {
    const selectedId = Number(event.target.value);
    this.selectedClient = this.clients.find(c => c.id === selectedId) || null;
    this.selectedCaseDetail = null;
    this.addressErrorMessage = '';
    this.visitForm.patchValue({ addressId: '' });

    if (!selectedId) {
      return;
    }

    this.isLoadingAddress = true;
    this.cdr.detectChanges();

    this.clientCaseService.getClientDataByCaseId(selectedId).subscribe({
      next: (detail) => {
        this.selectedCaseDetail = detail;
        this.isLoadingAddress = false;
        if (detail?.address?.id) {
          this.visitForm.patchValue({ addressId: detail.address.id });
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isLoadingAddress = false;
        if (err.status === 404) {
          this.addressErrorMessage = err.error?.message || 'No hay domicilios registrados para este cliente.';
        } else if (err.status === 403) {
          this.addressErrorMessage = err.error?.message || 'No tiene permisos para consultar este caso.';
        } else {
          this.addressErrorMessage = 'No se pudo obtener el domicilio registrado.';
        }
        this.cdr.detectChanges();
      }
    });
  }

  async obtenerUbicacion() {
    if (!navigator.geolocation) {
      alert('Tu dispositivo o navegador no soporta la geolocalización.');
      return;
    }

    try {
      if (navigator.permissions) {
        const permission = await navigator.permissions.query({ name: 'geolocation' });
        if (permission.state === 'denied') {
          alert('❌ El acceso al GPS está bloqueado.\n\nPara solucionarlo: Toca el icono de candado o configuración junto a la barra de direcciones de tu navegador, elige "Permisos", habilita la "Ubicación" y vuelve a intentarlo.');
          return;
        }
      }
    } catch (error) {
      console.warn('El navegador no soporta la API de Permisos, continuando...', error);
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        this.visitForm.patchValue({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude
        });
        this.cdr.detectChanges();
      },
      (error) => {
        let mensaje = 'Error desconocido al intentar conectar con el GPS.';
        if (error.code === error.PERMISSION_DENIED) {
          mensaje = 'Cancelaste el permiso de ubicación. Es obligatorio para continuar.';
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          mensaje = 'No se pudo obtener señal GPS. Comprueba que la "Ubicación" esté encendida en los ajustes rápidos de tu teléfono.';
        } else if (error.code === error.TIMEOUT) {
          mensaje = 'Se agotó el tiempo esperando la señal GPS. Intenta ponerte cerca de una ventana o al aire libre.';
        }
        alert(mensaje);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0
      }
    );
  }

  rellenadoRapido() {
    if (!this.visitForm.get('clientId')?.value && this.clients.length > 0) {
      const primerCliente = this.clients[0];
      this.visitForm.patchValue({ clientId: primerCliente.id });
      this.onClientChange({ target: { value: primerCliente.id } });
    }

    const hoy = new Date();
    const strHoy = new Date(hoy.getTime() - (hoy.getTimezoneOffset() * 60000)).toISOString().slice(0, 16);

    const manana = new Date(hoy);
    manana.setDate(manana.getDate() + 1);
    const yyyy = manana.getFullYear();
    const mm = String(manana.getMonth() + 1).padStart(2, '0');
    const dd = String(manana.getDate()).padStart(2, '0');
    const strManana = `${yyyy}-${mm}-${dd}`;

    this.visitForm.patchValue({
      visitDate: strHoy,
      addressTypeId: this.addressTypes.length > 0 ? this.addressTypes[0].id : '',
      attendedBy: 'Claudia Pérez (Prueba)',
      kinship: 'Sobrina',
      actionCodeId: this.actionCodes.length > 0 ? this.actionCodes[0].id : '',
      resultId: this.visitResults.length > 0 ? this.visitResults[0].id : '',
      noPaymentReasonId: this.noPaymentReasons.length > 0 ? this.noPaymentReasons[0].id : '',
      promiseAmount: 2500.50,
      promiseDate: strManana,
      propertyDescription: 'Fachada color beige de dos niveles, portón metálico negro y medidor visible.',
      comments: 'Visita de prueba generada automáticamente mediante rellenado rápido. Todo en orden.',
      businessActivity: 'Comercio General / Abarrotes',
      isOperating: 'SI',
      additionalContactName: 'Contacto de Prueba',
      additionalContactPhone: '2221234567',
      additionalContactEmail: 'prueba@correo.com'
    });
    this.cdr.detectChanges();
  }

  onSubmit() {
    this.errorMessage = '';
    this.successMessage = '';

    if (this.visitForm.invalid) {
      this.visitForm.markAllAsTouched();
      this.errorMessage = 'Completa los campos obligatorios marcados antes de registrar la visita.';
      return;
    }

    const formValues = this.visitForm.getRawValue();
    const hasAmount = formValues.promiseAmount !== null && formValues.promiseAmount !== '' && Number(formValues.promiseAmount) > 0;
    const hasDate = Boolean(formValues.promiseDate);

    // Regla del endpoint: promiseAmount y promisedDate deben venir juntos
    if ((hasAmount && !hasDate) || (!hasAmount && hasDate)) {
      this.errorMessage = 'Debe indicar tanto el importe como la fecha de la promesa de pago.';
      return;
    }

    if (formValues.promiseAmount !== null && formValues.promiseAmount !== '' && Number(formValues.promiseAmount) <= 0) {
      this.errorMessage = 'El importe de la promesa debe ser mayor a cero.';
      return;
    }

    this.isSubmitting = true;
    this.cdr.detectChanges();

    const visitRequestDTO: CreateVisitRequest = {
      caseId: Number(formValues.clientId),
      comments: formValues.comments.trim(),
      propertyDescription: formValues.propertyDescription.trim(),
      isOperating: formValues.isOperating,
      resultId: Number(formValues.resultId),
      actionCodeId: Number(formValues.actionCodeId),
      noPaymentReasonId: formValues.noPaymentReasonId ? Number(formValues.noPaymentReasonId) : null,
      attendedBy: formValues.attendedBy?.trim() || null,
      kinship: formValues.kinship?.trim() || null,
      businessActivity: formValues.businessActivity?.trim() || null,
      promiseAmount: hasAmount ? Number(Number(formValues.promiseAmount).toFixed(2)) : null,
      promisedDate: hasDate ? formValues.promiseDate : null
    };

    this.visitService.createVisit(visitRequestDTO).subscribe({
      next: (response) => {
        const detallePromesa = response?.promiseId ? ` (Promesa #${response.promiseId})` : '';
        this.finalizarFormulario(`¡Visita #${response.visitId} registrada exitosamente!${detallePromesa}`);
      },
      error: (err) => {
        this.isSubmitting = false;
        this.errorMessage = err.error?.message || 'Hubo un error al registrar la visita.';
        console.error('Error al guardar visita:', err);
        this.cdr.detectChanges();
      }
    });
  }

  logout() {
    this.authService.logout().subscribe(() => {
      this.router.navigate(['/login']);
    });
  }

  onFileChange(event: any) {
    if (event.target.files && event.target.files.length > 0) {
      const file = event.target.files[0];
      this.selectedFile = file;

      const reader = new FileReader();
      reader.onload = (e: any) => {
        this.photoPreview = e.target.result;
        this.cdr.detectChanges();
      };
      reader.readAsDataURL(file);
    }
  }

  quitarFoto() {
    this.selectedFile = null;
    this.photoPreview = null;
    if (this.fileInput) {
      this.fileInput.nativeElement.value = '';
    }
  }

  private finalizarFormulario(mensaje: string) {
    this.isSubmitting = false;
    this.successMessage = mensaje;
    this.errorMessage = '';
    this.visitForm.reset({
      isOperating: 'SI'
    });
    this.selectedClient = null;
    this.selectedCaseDetail = null;
    this.addressErrorMessage = '';
    this.selectedFile = null;
    this.photoPreview = null;
    this.availableAddresses = [];
    if (this.fileInput) this.fileInput.nativeElement.value = '';

    // Recargamos los casos asignados para reflejar el cambio de estado a VISITED
    this.cargarDatos();
    this.cdr.detectChanges();

    setTimeout(() => {
      this.successMessage = '';
      this.cdr.detectChanges();
    }, 5000);
  }
}