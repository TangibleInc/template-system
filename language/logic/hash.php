<?php

/**
 * Rule groups without their values, so the client can change values but not
 * fields or operands
 *
 * @see language/ajax/index.php
 * @see language/utils/hash.php
 */
$html->format_logic_signed_data = function( array $rule_groups ) use ( $html ) {

  $signed = array_map(
    fn( $rule_group ) => array_map(
      function( $rule ) {
        $rule = (array) $rule;
        unset( $rule['value'], $rule['value_2'] );
        return $rule;
      },
      (array) $rule_group
    ),
    $rule_groups
  );

  return $html->format_signed_data( $signed );
};
