package com.proyecto.servicios.validation;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import java.io.IOException;

/** Identificadores enteros JSON sin truncar fracciones ni convertir cadenas. */
public class LongEstricto extends JsonDeserializer<Long> {
    @Override public Long deserialize(JsonParser parser, DeserializationContext contexto) throws IOException {
        if (!parser.hasToken(JsonToken.VALUE_NUMBER_INT))
            return (Long) contexto.handleUnexpectedToken(Long.class, parser);
        return parser.getLongValue();
    }
}
