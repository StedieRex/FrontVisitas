import { Component, OnInit, ElementRef, ViewChild, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { VisitService, CreateVisitRequest } from '../../../core/services/visit/visit';
import { AuthService } from '../../../core/services/auth/auth';
import { ClientCaseService } from '../../../core/services/client-case/client-case.service';
import { ClientCase, ClientCaseDetail } from '../../../core/models/client-case.model';

interface SelectedPhoto {
  file: File;
  preview: string;
}

@Component({
  selector: 'app-visit-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './visit-form.html',
  styleUrl: './visit-form.scss'
})
export class VisitForm implements OnInit {
  @ViewChild('cameraInput') cameraInput!: ElementRef<HTMLInputElement>;
  @ViewChild('galleryInput') galleryInput!: ElementRef<HTMLInputElement>;

  visitForm: FormGroup;

  // Límites según contrato POST /visits
  readonly maxPhotos = 10;
  readonly maxPhotoSizeBytes = 10 * 1024 * 1024; // 10 MB por fotografía
  readonly maxTotalRequestBytes = 105 * 1024 * 1024; // 105 MB total
  todayDate = '';

  // Catálogos y Datos
  actionCodes: any[] = [];
  visitResults: any[] = [];
  noPaymentReasons: any[] = [];
  addressTypes: any[] = [];
  portfolios: any[] = [];

  // Fotografías (1 a 10)
  selectedPhotos: SelectedPhoto[] = [];
  photoErrorMessage = '';

  isSubmitting = false;
  successMessage = '';
  errorMessage = '';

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
    this.todayDate = this.getLocalTodayIso();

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
        // El backend permite máximo 7 decimales en latitud y longitud
        const lat = Number(position.coords.latitude.toFixed(7));
        const lng = Number(position.coords.longitude.toFixed(7));

        this.visitForm.patchValue({
          latitude: lat,
          longitude: lng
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

  async onFileChange(event: Event) {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = ''; // Permite volver a capturar o elegir el mismo archivo

    if (files.length === 0) {
      return;
    }

    this.photoErrorMessage = '';
    const errors: string[] = [];

    for (const file of files) {
      if (this.selectedPhotos.length >= this.maxPhotos) {
        errors.push(`Se alcanzó el máximo de ${this.maxPhotos} fotografías por visita.`);
        break;
      }

      if (file.size === 0) {
        errors.push(`"${file.name}" está vacía.`);
        continue;
      }

      if (file.size > this.maxPhotoSizeBytes) {
        errors.push(`"${file.name}" supera el tamaño máximo de 10 MB.`);
        continue;
      }

      const currentTotalBytes = this.selectedPhotos.reduce((acc, p) => acc + p.file.size, 0);
      if (currentTotalBytes + file.size > this.maxTotalRequestBytes) {
        errors.push(`Agregar "${file.name}" superaría el límite total de carga de la solicitud.`);
        continue;
      }

      const validSignature = await this.hasValidImageSignature(file);
      if (!validSignature) {
        errors.push(`"${file.name}" debe ser un archivo JPG, PNG o WebP válido.`);
        continue;
      }

      try {
        const preview = await this.readAsDataUrl(file);
        this.selectedPhotos.push({ file, preview });
      } catch {
        errors.push(`No se pudo leer la fotografía "${file.name}".`);
      }
    }

    if (errors.length > 0) {
      this.photoErrorMessage = errors.join(' ');
    }
    this.cdr.detectChanges();
  }

  quitarFoto(index: number) {
    this.selectedPhotos.splice(index, 1);
    this.photoErrorMessage = '';
    this.cdr.detectChanges();
  }

  quitarTodasFotos() {
    this.selectedPhotos = [];
    this.photoErrorMessage = '';
    this.resetFileInputs();
    this.cdr.detectChanges();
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
    const strManana = this.formatLocalDateIso(manana);

    // No modifica latitude, longitude ni selectedPhotos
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
      additionalContactPhone: '222 123 4567',
      additionalContactEmail: 'prueba@correo.com'
    });
    this.cdr.detectChanges();
  }

  onSubmit() {
    this.errorMessage = '';
    this.successMessage = '';
    this.todayDate = this.getLocalTodayIso();

    if (this.visitForm.invalid) {
      this.visitForm.markAllAsTouched();
      this.mostrarError('Completa todos los campos obligatorios antes de registrar la visita.');
      return;
    }

    const formValues = this.visitForm.getRawValue();
    const comments = String(formValues.comments ?? '').trim();
    const propertyDescription = String(formValues.propertyDescription ?? '').trim();

    if (!comments) {
      this.mostrarError('Los comentarios son obligatorios.');
      return;
    }

    if (!propertyDescription) {
      this.mostrarError('La descripción del inmueble es obligatoria.');
      return;
    }

    // Validación de latitud y longitud (están deshabilitadas en el FormGroup, por eso se validan aquí)
    if (formValues.latitude === '' || formValues.latitude === null || formValues.longitude === '' || formValues.longitude === null) {
      this.mostrarError('Debes capturar las coordenadas GPS (latitud y longitud) antes de registrar la visita.');
      return;
    }

    const lat = Number(formValues.latitude);
    const lng = Number(formValues.longitude);

    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      this.mostrarError('La latitud debe estar entre -90 y 90.');
      return;
    }

    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      this.mostrarError('La longitud debe estar entre -180 y 180.');
      return;
    }

    // Validación de fotografías (1 a 10 obligatorias)
    if (this.selectedPhotos.length === 0) {
      this.mostrarError('Debe adjuntar al menos una fotografía (JPG, PNG o WebP).');
      return;
    }

    if (this.selectedPhotos.length > this.maxPhotos) {
      this.mostrarError(`La visita permite máximo ${this.maxPhotos} fotografías.`);
      return;
    }

    // Validación de contacto adicional (opcional)
    const contactName = String(formValues.additionalContactName ?? '').trim();
    const contactPhone = String(formValues.additionalContactPhone ?? '').trim();
    const contactEmail = String(formValues.additionalContactEmail ?? '').trim();

    if (contactName.length > 255) {
      this.mostrarError('El nombre del contacto adicional no puede exceder 255 caracteres.');
      return;
    }

    if (contactPhone) {
      if (contactPhone.length > 20) {
        this.mostrarError('El teléfono del contacto adicional no puede exceder 20 caracteres.');
        return;
      }
      const phoneRegex = /^(?=.*\d)[0-9+\-()\s]{1,20}$/;
      if (!phoneRegex.test(contactPhone)) {
        this.mostrarError('El teléfono del contacto adicional solo admite dígitos, espacios, +, -, ( y ), con al menos un dígito.');
        return;
      }
    }

    if (contactEmail) {
      if (contactEmail.length > 255) {
        this.mostrarError('El correo del contacto adicional no puede exceder 255 caracteres.');
        return;
      }
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(contactEmail)) {
        this.mostrarError('El correo del contacto adicional tiene un formato inválido.');
        return;
      }
    }

    // Validación de promesa de pago (promiseAmount y promiseDate juntos)
    const rawAmountStr =
      formValues.promiseAmount === null || formValues.promiseAmount === undefined
        ? ''
        : String(formValues.promiseAmount).trim();
    const promiseDateStr = String(formValues.promiseDate ?? '').trim();
    const hasAmount = rawAmountStr !== '';
    const hasDate = promiseDateStr !== '';

    if (hasAmount !== hasDate) {
      this.mostrarError('Debe indicar el importe y la fecha de la promesa.');
      return;
    }

    let promiseAmount: number | null = null;
    if (hasAmount && hasDate) {
      const parsedAmount = Number(rawAmountStr);
      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        this.mostrarError('El importe de la promesa debe ser mayor a cero.');
        return;
      }
      if (!/^\d+(\.\d{1,2})?$/.test(rawAmountStr)) {
        this.mostrarError('El importe de la promesa debe tener máximo dos decimales.');
        return;
      }
      if (promiseDateStr < this.todayDate) {
        this.mostrarError('La fecha de la promesa no puede ser anterior a hoy.');
        return;
      }
      promiseAmount = parsedAmount;
    }

    this.isSubmitting = true;
    this.cdr.detectChanges();

    const visitRequestDTO: CreateVisitRequest = {
      caseId: Number(formValues.clientId),
      comments,
      propertyDescription,
      isOperating: formValues.isOperating,
      resultId: Number(formValues.resultId),
      actionCodeId: Number(formValues.actionCodeId),
      noPaymentReasonId: formValues.noPaymentReasonId ? Number(formValues.noPaymentReasonId) : null,
      attendedBy: String(formValues.attendedBy ?? '').trim() || null,
      kinship: String(formValues.kinship ?? '').trim() || null,
      businessActivity: String(formValues.businessActivity ?? '').trim() || null,
      latitude: Number(lat.toFixed(7)),
      longitude: Number(lng.toFixed(7)),
      addressTypeId: Number(formValues.addressTypeId),
      additionalContactName: contactName || null,
      additionalContactPhone: contactPhone || null,
      additionalContactEmail: contactEmail || null,
      promiseAmount,
      promiseDate: hasDate ? promiseDateStr : null
    };

    const photosToUpload = this.selectedPhotos.map(p => p.file);

    this.visitService.createVisit(visitRequestDTO, photosToUpload).subscribe({
      next: (response) => {
        const detallePromesa = response?.promiseId ? ` (Promesa #${response.promiseId})` : '';
        this.finalizarFormulario(`¡Visita #${response.visitId} registrada exitosamente!${detallePromesa}`);
      },
      error: (err) => {
        this.isSubmitting = false;
        let mensaje = err.error?.message;
        if (!mensaje) {
          if (err.status === 413) {
            mensaje = 'Una fotografía supera los 10 MB o la solicitud excede el límite permitido (105 MB).';
          } else if (err.status === 415) {
            mensaje = 'El servidor rechazó el formato de la solicitud (se requiere multipart/form-data).';
          } else {
            mensaje = 'Hubo un error al registrar la visita.';
          }
        }
        this.mostrarError(mensaje);
        console.error('Error al guardar visita:', err);
      }
    });
  }

  logout() {
    this.authService.logout().subscribe(() => {
      this.router.navigate(['/login']);
    });
  }

  private mostrarError(mensaje: string) {
    this.errorMessage = mensaje;
    this.cdr.detectChanges();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  private resetFileInputs() {
    if (this.cameraInput?.nativeElement) this.cameraInput.nativeElement.value = '';
    if (this.galleryInput?.nativeElement) this.galleryInput.nativeElement.value = '';
  }

  private finalizarFormulario(mensaje: string) {
    this.isSubmitting = false;
    this.successMessage = mensaje;
    this.errorMessage = '';
    this.photoErrorMessage = '';
    this.visitForm.reset({
      isOperating: 'SI'
    });
    this.selectedClient = null;
    this.selectedCaseDetail = null;
    this.addressErrorMessage = '';
    this.selectedPhotos = [];
    this.resetFileInputs();

    // Recarga los casos asignados para reflejar el cambio de estado a VISITED
    this.cargarDatos();
    this.cdr.detectChanges();
    window.scrollTo({ top: 0, behavior: 'smooth' });

    setTimeout(() => {
      this.successMessage = '';
      this.cdr.detectChanges();
    }, 5000);
  }

  private getLocalTodayIso(): string {
    return this.formatLocalDateIso(new Date());
  }

  private formatLocalDateIso(date: Date): string {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  private readAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error('Error al leer archivo'));
      reader.readAsDataURL(file);
    });
  }

  // Verifica la firma binaria real (JPG, PNG o WebP), igual que el backend
  private async hasValidImageSignature(file: File): Promise<boolean> {
    try {
      const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      if (header.length < 12) return false;

      const isJpg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
      const isPng =
        header[0] === 0x89 &&
        header[1] === 0x50 &&
        header[2] === 0x4e &&
        header[3] === 0x47 &&
        header[4] === 0x0d &&
        header[5] === 0x0a &&
        header[6] === 0x1a &&
        header[7] === 0x0a;
      const isWebp =
        header[0] === 0x52 &&
        header[1] === 0x49 &&
        header[2] === 0x46 &&
        header[3] === 0x46 &&
        header[8] === 0x57 &&
        header[9] === 0x45 &&
        header[10] === 0x42 &&
        header[11] === 0x50;

      return isJpg || isPng || isWebp;
    } catch {
      return false;
    }
  }
}