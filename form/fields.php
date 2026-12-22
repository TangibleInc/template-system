<?php

/**
 * Top-level names of the input, textarea and select elements, the keys the
 * frontend submits: getFormData() nests a name on "." and "["
 *
 * @see ./src/getFormData.ts
 * @see $html->table_collect_filters() in /modules/table/filter.php
 */
$html->get_form_field_names = function( array $nodes ) use ( $html ): array {

  $names = [];

  foreach ( $nodes as $node ) {

    $tag = strtolower( $node['tag'] ?? '' );
    if ( $tag === '' ) continue;

    $name = $node['attributes']['name'] ?? null;

    if ( is_string( $name ) && in_array( $tag, [ 'input', 'textarea', 'select' ] ) ) {

      /**
       * Array and nested fields are submitted under their top-level key:
       * "items[]", "address[city]" and "address.city" under "items" and "address"
       */
      $key = substr( $name, 0, strcspn( $name, '.[' ) );

      if ( $key !== '' ) $names[] = $key;
    }

    $names = array_merge(
      $names,
      $html->get_form_field_names( $node['children'] ?? [] )
    );
  }

  return array_values( array_unique( $names ) );
};
