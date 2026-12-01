package com.proyecto.servicios.exception;

/** Errores de administración de clientes, usuarios, roles y restablecimiento de
 * contraseña. Solo códigos públicos controlados; nunca detalles internos. */
public class GestionException extends RuntimeException {
    private final int status;
    private final String codigo;
    public GestionException(int status, String codigo) { super(codigo); this.status=status; this.codigo=codigo; }
    public int getStatus() { return status; }
    public String getCodigo() { return codigo; }
}
