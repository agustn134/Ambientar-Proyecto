// Contenido público: ejemplos expresamente ilustrativos, sin datos ni saldos de clientes.
export function renderLandingContent() {
  return `
    <section class="landing-section editorial-features" id="funciones" aria-labelledby="landing-features-heading">
      <div class="editorial-copy">
        <p class="section-kicker">Funcionalidades principales</p>
        <h2 id="landing-features-heading">Menos vueltas.<br>Más claridad en <em>cada paso.</em></h2>
        <p class="editorial-intro">De encontrar tu servicio a consultar el resultado: lo importante, siempre a la mano.</p>
        <div class="feature-switcher" role="tablist" aria-label="Explorar funciones de GPago" aria-orientation="vertical">
          <button type="button" role="tab" id="feature-tab-0" aria-controls="feature-panel-0" aria-selected="true" data-feature="0"><span class="feature-number">01</span><span><strong>Encuentra lo que necesitas</strong><span>Busca por servicio o categoría y conoce el producto antes de elegirlo.</span></span></button>
          <button type="button" role="tab" id="feature-tab-1" aria-controls="feature-panel-1" aria-selected="false" tabindex="-1" data-feature="1"><span class="feature-number">02</span><span><strong>Revisa antes de confirmar</strong><span>Comprueba el servicio, la referencia y el importe. Tú decides cuándo continuar.</span></span></button>
          <button type="button" role="tab" id="feature-tab-2" aria-controls="feature-panel-2" aria-selected="false" tabindex="-1" data-feature="2"><span class="feature-number">03</span><span><strong>Sigue cada operación</strong><span>Consulta el estado en tu historial y abre su comprobante o constancia.</span></span></button>
        </div>
      </div>
      <div class="feature-showcase">
        <p class="preview-caption">Una mirada al recorrido · Vista ilustrativa</p>
        <div class="product-preview" role="tabpanel" id="feature-panel-0" aria-labelledby="feature-tab-0" tabindex="0">
          <div class="preview-topline"><span class="preview-wordmark">GPago</span><span>Servicios</span></div>
          <h3>¿Qué necesitas hoy?</h3><div class="preview-search">Buscar un servicio o recarga</div>
          <div class="preview-categories"><span>Telefonía</span><span>Internet</span><span>Servicios</span></div>
          <div class="preview-product"><span class="preview-symbol">01</span><div><strong>Recargas</strong><span>Elige tu compañía y producto</span></div><span aria-hidden="true">↗</span></div>
          <div class="preview-product"><span class="preview-symbol">02</span><div><strong>Servicios del hogar</strong><span>Consulta las opciones del catálogo</span></div><span aria-hidden="true">↗</span></div>
          <p class="preview-note">La disponibilidad se consulta al entrar a tu cuenta.</p>
        </div>
        <div class="product-preview" role="tabpanel" id="feature-panel-1" aria-labelledby="feature-tab-1" tabindex="0" hidden>
          <div class="preview-topline"><span class="preview-wordmark">GPago</span><span>Revisión</span></div>
          <h3>Los detalles cuentan.</h3><p class="preview-note">Antes de enviar una operación, revisa:</p>
          <ol class="preview-checklist"><li>Servicio y producto elegidos</li><li>Teléfono o referencia de tu recibo</li><li>Importe y cuenta que utilizarás</li></ol>
          <div class="preview-message">La confirmación siempre está en tus manos.</div>
        </div>
        <div class="product-preview" role="tabpanel" id="feature-panel-2" aria-labelledby="feature-tab-2" tabindex="0" hidden>
          <div class="preview-topline"><span class="preview-wordmark">GPago</span><span>Historial</span></div>
          <h3>Un estado claro.<br>Un siguiente paso.</h3>
          <div class="preview-state"><strong>Confirmado</strong><span>Abre tu comprobante de pago.</span></div>
          <div class="preview-state"><strong>Pendiente de confirmación</strong><span>Consulta el estado antes de volver a pagar.</span></div>
          <div class="preview-state"><strong>No realizado</strong><span>Revisa la constancia del intento.</span></div>
          <p class="preview-note">Ejemplos de estados, no operaciones reales.</p>
        </div>
        <p class="showcase-footnote">El catálogo y los resultados reales aparecen dentro de tu cuenta.</p>
      </div>
    </section>

    <section class="landing-section journey-section" id="como-funciona" aria-labelledby="landing-how-heading">
      <div class="editorial-section-heading"><div><p class="section-kicker">Cómo funciona</p><h2 id="landing-how-heading">Empieza a tu ritmo.<br>Continúa con <em>confianza.</em></h2></div><p>Un recorrido guiado, con la información necesaria en cada momento.</p></div>
      <ol class="journey-steps">
        <li><span class="journey-number">01</span><h3>Crea tu cuenta</h3><p>Ten a la mano tus datos personales, CURP, RFC, domicilio y un correo al que tengas acceso. El registro te guía paso a paso.</p><a href="/crear-cuenta" data-route>Comenzar registro <span aria-hidden="true">↗</span></a></li>
        <li><span class="journey-number">02</span><h3>Elige y revisa</h3><p>Encuentra tu servicio, captura el teléfono o la referencia y comprueba el resumen antes de confirmar.</p><span class="journey-detail">Servicio · Referencia · Importe</span></li>
        <li><span class="journey-number">03</span><h3>Consulta el resultado</h3><p>Revisa el estado de la operación y conserva su detalle. Si sigue pendiente, consulta su evolución antes de intentar otro pago.</p><span class="journey-detail">Todo queda en tu historial</span></li>
      </ol>
    </section>

    <section class="landing-section receipt-story" aria-labelledby="receipt-story-heading">
      <div class="receipt-illustration" aria-label="Contenido ilustrativo de un comprobante">
        <div class="paper-receipt"><span class="preview-wordmark">GPago</span><p class="paper-title">Cada detalle,<br>en su lugar.</p><div class="paper-rule"></div><dl><div><dt>Tu servicio</dt><dd>Producto elegido</dd></div><div><dt>Seguimiento</dt><dd>Folio de operación</dd></div><div><dt>Referencia interna</dt><dd>UPC</dd></div><div><dt>Información</dt><dd>Leyenda del producto</dd></div></dl><p>Vista ilustrativa. No acredita un pago.</p></div>
      </div>
      <div class="editorial-copy"><p class="section-kicker">Historial y comprobantes</p><h2 id="receipt-story-heading">Tu operación termina.<br>El detalle <em>se queda.</em></h2><p class="editorial-intro">Vuelve a lo que necesitas sin buscar entre capturas de pantalla.</p><ul class="editorial-benefits"><li><strong>Consulta desde tu historial</strong><span>Filtra por fecha o estado y abre el detalle de cada operación.</span></li><li><strong>Distingue el resultado</strong><span>Un pago confirmado tiene comprobante. Un intento fallido o pendiente tiene una constancia que explica su estado.</span></li><li><strong>Recibe el comprobante por correo</strong><span>Cuando se confirma un pago, se programa el envío al correo registrado. También puedes consultarlo en la aplicación.</span></li></ul></div>
    </section>

    <section class="landing-section trust-section" id="seguridad" aria-labelledby="landing-security-heading">
      <div class="editorial-section-heading"><div><p class="section-kicker">Seguridad y control operativo</p><h2 id="landing-security-heading">Más control para ti.<br>Más cuidado en <em>lo importante.</em></h2></div><p>Protecciones que acompañan el acceso y el seguimiento de tus operaciones.</p></div>
      <div class="trust-grid"><article><span class="trust-label">ACCESO</span><h3>Un paso más para entrar</h3><p>Después de tu contraseña, te pedimos un código temporal enviado a tu correo. No lo compartas con nadie.</p></article><article><span class="trust-label">SESIÓN</span><h3>Tu cuenta, bajo tu control</h3><p>Si hay una sesión activa en otra plataforma, tú decides si quieres cerrarla para continuar.</p></article><article><span class="trust-label">OPERACIONES</span><h3>Sin reintentos a ciegas</h3><p>Si se pierde la conexión, la solicitud no se vuelve a enviar automáticamente. Consulta el resultado antes de volver a pagar.</p></article></div>
    </section>

    <section class="landing-section faq-editorial" id="ayuda" aria-labelledby="landing-faq-heading">
      <div class="editorial-copy"><p class="section-kicker">Preguntas frecuentes</p><h2 id="landing-faq-heading">Antes de empezar,<br><em>resolvamos tus dudas.</em></h2><p class="editorial-intro">Respuestas claras para usar GPago con tranquilidad.</p><a class="text-link" href="/restablecer" data-route>¿Necesitas recuperar tu acceso? ↗</a></div>
      <div class="landing-faq">
        <details class="landing-faq-item"><summary>¿Qué necesito para crear mi cuenta?</summary><p>Tus datos personales, fecha y entidad de nacimiento, CURP, RFC, domicilio con código postal, teléfono, ocupación y un correo al que puedas acceder. El formulario indica qué datos son obligatorios y te permite revisar antes de enviar.</p></details>
        <details class="landing-faq-item"><summary>¿Qué servicios y recargas puedo encontrar?</summary><p>Al iniciar sesión puedes consultar el catálogo disponible, buscar por nombre y revisar los datos de cada producto. Las opciones pueden cambiar; confirma siempre la información antes de pagar.</p></details>
        <details class="landing-faq-item"><summary>¿Qué hago si se corta la conexión durante un pago?</summary><p>No repitas el pago de inmediato. Vuelve a consultar la operación o búscala en Historial. Si aparece pendiente, todavía no hay una confirmación definitiva y debe aclararse antes de intentar otro pago.</p></details>
        <details class="landing-faq-item"><summary>¿Un estado pendiente significa que mi pago falló?</summary><p>No. Significa que aún no se puede confirmar el resultado. Su constancia no acredita un pago confirmado. Consulta el estado; no asumas que es seguro volver a pagar.</p></details>
        <details class="landing-faq-item"><summary>¿Dónde encuentro mis comprobantes?</summary><p>En Historial, dentro de tu cuenta. Abre la operación para ver su detalle y el comprobante o constancia correspondiente. Cuando se confirma un pago, también se programa el envío por correo; si no llega, revisa correo no deseado y consulta el historial.</p></details>
        <details class="landing-faq-item"><summary>¿Qué hago si no llega mi código de acceso?</summary><p>Revisa la dirección con la que ingresaste y la carpeta de correo no deseado. Puedes solicitar un nuevo código desde la pantalla de verificación cuando la opción esté disponible. Usa siempre el más reciente.</p></details>
      </div>
    </section>

    <section class="landing-section landing-cta-banner editorial-cta" aria-labelledby="landing-start-heading"><p class="section-kicker">Comienza a usar GPago</p><h2 id="landing-start-heading">Tus pendientes.<br>Un lugar para <em>resolverlos.</em></h2><p>Crea tu cuenta y conoce los servicios disponibles.<br>Si ya tienes una, continúa donde lo dejaste.</p><div class="actions-wrap"><a class="btn btn-secondary btn-lg" href="/crear-cuenta" data-route>Crear cuenta</a><a class="btn btn-primary btn-lg" href="/login" data-route>Iniciar sesión</a></div></section>`;
}

export function mountFeatureSwitcher(root) {
  const tabs = [...(root.querySelectorAll?.('[data-feature]') || [])];
  const select = (index, focus = false) => tabs.forEach((tab, i) => {
    tab.setAttribute('aria-selected', String(i === index));
    tab.tabIndex = i === index ? 0 : -1;
    const panel = root.querySelector(`#feature-panel-${i}`);
    if (panel) panel.hidden = i !== index;
    if (focus && i === index) tab.focus();
  });
  const handlers = tabs.map((tab, i) => {
    const click = () => select(i);
    const key = event => {
      let next;
      if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (i + 1) % tabs.length;
      if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (i + tabs.length - 1) % tabs.length;
      if (event.key === 'Home') next = 0;
      if (event.key === 'End') next = tabs.length - 1;
      if (next !== undefined) { event.preventDefault(); select(next, true); }
    };
    tab.addEventListener('click', click); tab.addEventListener('keydown', key);
    return () => { tab.removeEventListener('click', click); tab.removeEventListener('keydown', key); };
  });
  return () => handlers.forEach(stop => stop());
}
