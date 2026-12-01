package com.proyecto.servicios.model.fondeo;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import java.io.IOException;
import java.math.BigDecimal;

/** Importe JSON numérico decimal: sin cadenas, exponentes ni redondeo implícito. */
public class MontoFondeoEstricto extends JsonDeserializer<BigDecimal> {
    @Override public BigDecimal deserialize(JsonParser parser, DeserializationContext contexto) throws IOException {
        if (!parser.currentToken().isNumeric() || !parser.getText().matches("[0-9]{1,10}(\\.[0-9]{1,2})?")) {
            return (BigDecimal) contexto.handleUnexpectedToken(BigDecimal.class, parser);
        }
        return parser.getDecimalValue();
    }
}
