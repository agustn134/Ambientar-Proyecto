package com.proyecto.servicios.validation;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import java.io.IOException;

/** Los permisos solo aceptan los literales JSON true/false. */
public class BooleanEstricto extends JsonDeserializer<Boolean> {
    @Override public Boolean deserialize(JsonParser parser, DeserializationContext contexto) throws IOException {
        if (!parser.hasToken(JsonToken.VALUE_TRUE) && !parser.hasToken(JsonToken.VALUE_FALSE))
            return (Boolean) contexto.handleUnexpectedToken(Boolean.class, parser);
        return parser.getBooleanValue();
    }
}
